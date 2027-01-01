// Kilowatts and amps, what a whole board comes to, and motors.

import { Cable, CircuitBoard, Plus, Sigma, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { OCPD_TYPE } from '../../elec/bs7671'
import { ALLOWED, COOKER_SOCKET, TRIPS, allowedText, ampsFor, demandSum, holdsStart, kwFor, motorAmps, type Curve, type LoadSort, type Premises } from '../../elec/tools'
import { useStore } from '../../model/store'
import type { Board, CircuitKind } from '../../model/types'
import { Num, Seg, Select, Toggle } from '../../ui/kit'
import { KIND_CHOICES, isLoad, setKind, takeBack, typeIn, useFigures, usualFor, type Load } from './figures'
import { loadsOn, sortOf } from './job'
import { Answer, Calc, Fig, FromRow, Greys, LoadBoxes, PhaseToggle, PickBoard, Small, Step, Steps, Sums, UseOn } from './parts'
import { openCalc, useSum } from './use'

const plain = (n: number, dp = 1) => String(Number(n.toFixed(dp)))
/** What something is divided by: in brackets where there is more than one of them. */
const under = (...by: (string | false)[]) => {
  const all = by.filter(Boolean)
  return all.length > 1 ? `(${all.join(' × ')})` : all.join('')
}

/** On to the size of a cable for a load that has just been worked out: whatever suits it, not what was chosen for something else. */
const sizeFor = (amps: number, kind: CircuitKind, more: Parameters<typeof typeIn>[0] = {}) => {
  setKind(kind)
  typeIn({ amps: Number(amps.toFixed(1)), rating: 0, csa: 0, ...more }, kind)
  openCalc('cable')
}

/** Put what has just been worked out with the rest of what is on a board. */
function ToDemand({ load }: { load: Load }) {
  const { loads = [] } = useFigures().rest
  const add = () => {
    typeIn({ loads: [load, ...loads] })
    openCalc('demand')
  }
  return <Step icon={<Sigma size={18} />} label="Add it to a maximum demand" say={loads.length ? `With the ${loads.length === 1 ? 'one' : loads.length} there already` : 'With everything else on the board'} onClick={add} />
}

export function Power() {
  const { kind, rest } = useFigures()
  // the current a ring is worked out for is not a load
  const s = useSum(kind === 'ring' ? 'other' : undefined)
  const { f, v } = s
  const amps = { label: f.three ? 'In each phase' : 'Current', n: plain(f.amps), unit: 'A' }
  const kw = { label: 'Load', n: plain(f.kw, 2), unit: 'kW' }
  const sort = sortOf(f.kind, !!rest.shop)
  // the lines that say what they are by themselves need no name
  const name = s.of?.name ?? (sort === 'full' && f.kind !== 'other' ? KIND_CHOICES.find((x) => x.value === f.kind)?.label : undefined)
  return (
    <Calc
      boxes={
        <>
          <FromRow ring={false} />
          <div className="grid c2">
            <LoadBoxes s={s} />
            <Fig s={s} at="u0" label="Volts, line to neutral" unit="V" dp={0} />
            <Fig s={s} at="pf" label="Power factor" hint="1 for heating" />
          </div>
          <PhaseToggle s={s} />
          <Greys s={s} />
        </>
      }
      answer={
        <Answer figs={v.amps !== undefined ? [kw, amps] : [amps, kw]}>
          {f.three ? 'Three-phase, spread evenly' : 'Single-phase'}, at {plain(f.u0)} V{f.three ? ' to neutral' : ''}
          {f.pf === 1 ? '' : ` and a power factor of ${plain(f.pf, 2)}`}.
        </Answer>
      }
    >
      <Steps>
        <Step on icon={<Cable size={18} />} label={`Size a cable for ${plain(f.amps)} A`} onClick={() => sizeFor(f.amps, isLoad(kind) && kind !== 'distribution' ? kind : 'other', v.amps === undefined ? { kw: f.kw, amps: undefined } : {})} />
        <UseOn s={s} anywhere={false} on={false} />
        <ToDemand load={{ sort, amps: Number(f.amps.toFixed(1)), n: 1, ...(name ? { name } : {}) }} />
      </Steps>
      <Sums
        rows={[
          [`I = P ÷ ${under(f.three && '3', 'U0', f.pf !== 1 && 'cos φ')}: ${plain(f.kw * 1000, 0)} ÷ ${under(f.three && '3', plain(f.u0), f.pf !== 1 && plain(f.pf, 2))}`, `${plain(f.amps)} A`],
          f.pf !== 1 && ['Apparent power', `${plain(f.kw / f.pf, 2)} kVA`],
        ]}
      />
    </Calc>
  )
}

// ───────────────────────── Maximum demand ─────────────────────────

const SORTS: Record<LoadSort, string> = { lighting: 'Lighting', sockets: 'Socket circuit', cooking: 'Cooker or hob', shower: 'Shower, instant water heater', power: 'Other heating and power', motor: 'Motor', full: 'Anything counted in full' }

/** What can be put on in one press, at what such a circuit usually is. */
const ADD: { label: string; sort: LoadSort; kind: CircuitKind; name?: string }[] = [
  { label: 'Sockets', sort: 'sockets', kind: 'ring' },
  { label: 'Lights', sort: 'lighting', kind: 'lighting' },
  { label: 'Cooker', sort: 'cooking', kind: 'cooker' },
  { label: 'Shower', sort: 'shower', kind: 'shower' },
  { label: 'Immersion', sort: 'full', kind: 'immersion', name: 'Immersion heater' },
  { label: 'Car charger', sort: 'full', kind: 'ev', name: 'Car charger' },
  { label: 'Boiler', sort: 'full', kind: 'heating', name: 'Heating or boiler' },
  { label: 'Something else', sort: 'power', kind: 'other' },
]
const usualLoad = (kind: CircuitKind) => (kind === 'other' ? 10 : (usualFor(kind).ib ?? usualFor(kind).ocpd.rating))

export function Demand() {
  const { rest } = useFigures()
  const { f } = useSum()
  const p = useStore((s) => s.project)
  const [picking, setPicking] = useState(false)
  const where: Premises = rest.shop ? 'shop' : 'home'
  const loads = rest.loads ?? []
  // kilowatts go by the volts there are now
  const lines = loads.map((x) => (x.kw === undefined ? x : { ...x, amps: ampsFor(x.kw, f.u0) }))
  const sum = demandSum(lines, where)
  const spare = rest.fuse === undefined ? undefined : rest.fuse - sum.after
  const put = (to: Load[]) => typeIn({ loads: to.length ? to : undefined })
  const change = (i: number, x: Partial<Load>) => put(loads.map((l, j) => (j === i ? { ...l, ...x } : l)))
  // another of the same is one more of it, for as long as nobody has made it different
  const add = (x: Load) => {
    const i = loads.findIndex((l) => l.sort === x.sort && l.name === x.name && l.amps === x.amps && l.kw === undefined)
    if (i < 0) put([x, ...loads])
    else change(i, { n: loads[i].n + 1 })
  }
  const boards = p?.boards.filter((b) => p.circuits.some((c) => c.boardId === b.id)) ?? []
  const take = (b: Board) => {
    const back = takeBack()
    const { loads: on, fuse, phase } = loadsOn(p!, b)
    typeIn({ loads: on, fuse, shop: p!.premises === 'domestic' ? undefined : true })
    if (loads.length || phase) useStore.getState().toastWith(`Filled in from ${b.name}${phase ? `, by ${phase}, its busiest phase` : ''}`, { label: 'Undo', run: back })
  }
  const sorts = (Object.keys(SORTS) as LoadSort[]).filter((x) => ALLOWED[where][x])
  return (
    <Calc
      boxes={
        <>
          {!!boards.length && (
            <button className="btn calc-take" onClick={() => (boards.length === 1 ? take(boards[0]) : setPicking(true))}>
              <CircuitBoard size={16} /> From a board on this build
            </button>
          )}
          {picking && p && <PickBoard p={p} title="Which board?" boards={boards} onPick={take} onClose={() => setPicking(false)} />}
          <Seg
            value={where}
            onChange={(x) => typeIn({ shop: x === 'shop' || undefined })}
            options={[
              { value: 'home', label: 'A home' },
              { value: 'shop', label: 'A shop or office' },
            ]}
          />
          <div className="calc-add">
            {ADD.map((x) => (
              <button key={x.label} className="btn sm" onClick={() => add({ sort: where === 'shop' && x.kind === 'heating' ? 'power' : x.sort, amps: usualLoad(x.kind), n: 1, ...(x.name ? { name: x.name } : {}) })}>
                <Plus size={14} /> {x.label}
              </button>
            ))}
          </div>
          {lines.map((x, i) => (
            <div key={i} className="calc-line">
              <div className="row">
                <div className="grow">
                  <Select label={x.name ?? 'What it is'} className={x.name ? '' : 'calc-bare'} value={x.sort} onChange={(sort) => change(i, { sort })} options={(sorts.includes(x.sort) ? sorts : [...sorts, x.sort]).map((q) => ({ value: q, label: SORTS[q] }))} />
                </div>
                <button className="icon-btn" onClick={() => put(loads.filter((_, j) => j !== i))} aria-label={`Take ${x.name ?? SORTS[x.sort]} off`} title="Take it off">
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="grid c3 calc-three">
                <Num label="Each" unit="A" dp={1} min={0} value={loads[i].kw === undefined ? x.amps : undefined} placeholder={plain(x.amps)} onChange={(a) => change(i, { amps: a ?? 0, kw: undefined })} />
                <Num label="or" unit="kW" dp={2} min={0} value={loads[i].kw} placeholder={plain((x.amps * f.u0) / 1000, 2)} onChange={(kw) => change(i, { kw, ...(kw === undefined ? { amps: Number(x.amps.toFixed(1)) } : {}) })} />
                <Num label="How many" dp={0} min={1} required value={x.n} onChange={(n) => change(i, { n: Math.round(n ?? 1) })} />
              </div>
              {x.sort === 'cooking' && where === 'home' && <Toggle label={`Socket on its switch, ${COOKER_SOCKET} A`} checked={!!x.socket} onChange={(socket) => change(i, { socket: socket || undefined })} />}
            </div>
          ))}
          <Num label="Main fuse" unit="A" dp={0} min={0} value={rest.fuse} placeholder="to see what is left" onChange={(fuse) => typeIn({ fuse })} />
        </>
      }
      answer={
        <Answer
          figs={[
            { label: 'After diversity', n: loads.length ? plain(sum.after, 0) : '—', unit: loads.length ? 'A' : undefined },
            { label: 'With everything on', n: loads.length ? plain(sum.all, 0) : '—', unit: loads.length ? 'A' : undefined },
          ]}
          status={spare === undefined || !loads.length ? undefined : spare >= 0 ? 'pass' : 'fail'}
          chip={spare === undefined ? undefined : spare >= 0 ? `${plain(spare, 0)} A to spare` : `${plain(-spare, 0)} A over`}
        >
          {loads.length ? `${plain((sum.after * f.u0) / 1000)} kW, taking it that not everything is on at once.` : 'Put in what there is, a press for each.'}
        </Answer>
      }
    >
      <Steps>{sum.after > 0 && <Step on icon={<Cable size={18} />} label={`Size a sub-main for ${plain(sum.after, 0)} A`} say="A cable to carry all of it to another board" onClick={() => sizeFor(sum.after, 'distribution')} />}</Steps>
      {!!sum.rows.length && <Sums title="How it was worked out" rows={sum.rows.map((x) => [`${SORTS[x.sort]}: ${plain(x.all)} A${x.sort === 'full' ? '' : `, ${allowedText(x.sort, where)}`}${x.sort === 'cooking' && lines.some((q) => q.sort === 'cooking' && q.socket) && where === 'home' ? `, and ${COOKER_SOCKET} A for the socket` : ''}`, `${plain(x.after)} A`])} />}
      <Small>
        On-Site Guide, Appendix A, for {where === 'home' ? 'one home' : 'a small shop, a store or an office'}. It is a guide, not a rule: go by what is known about how the place is used. Count immersion heaters, storage heaters, floor heating and car chargers in full. On three phases, put in what is on the busiest phase.
        {where === 'shop' && p && p.premises !== 'domestic' && ' The estimate on the build’s own pages goes by a home’s allowances, so it may be lower.'}
      </Small>
    </Calc>
  )
}

// ───────────────────────── Motors ─────────────────────────

const STARTS = {
  direct: { label: 'Straight on', times: 7 },
  star: { label: 'Star-delta', times: 2.5 },
  soft: { label: 'Soft start', times: 3 },
} as const

export function Motor() {
  const { rest } = useFigures()
  const { f } = useSum('motor')
  const eff = rest.eff || 0.85
  const pf = rest.motorPf || 0.85
  // most of any size are three-phase
  const three = rest.three ?? (rest.motorKw ?? 4) >= 3
  // the current on its plate is better than one that is worked out
  const plate = rest.motorA
  const kw = rest.motorKw ?? (plate === undefined ? 4 : kwFor(plate, f.u0, pf, three) * eff)
  const start = rest.start ?? 'direct'
  const times = rest.times || STARTS[start].times
  const run = plate ?? motorAmps(kw, f.u0, eff, pf, three)
  const starting = run * times
  const { ratings } = OCPD_TYPE.MCB
  const holds = (['B', 'C', 'D'] as const).map((curve) => ({ curve, rating: holdsStart(curve, run, starting, ratings) }))
  const pick = holds.find((x) => x.curve === 'C' && x.rating && x.rating <= run * 2.5) ?? holds.find((x) => x.curve === 'D' && x.rating) ?? holds.find((x) => x.rating)
  return (
    <Calc
      boxes={
        <>
          <div className="grid c2">
            <Num label="Power on its plate" unit="kW" dp={2} min={0} value={rest.motorKw} placeholder={plain(kw, 2)} onChange={(motorKw) => typeIn({ motorKw })} />
            <Num label="or its full-load amps" unit="A" dp={1} min={0} value={plate} placeholder={plain(run)} onChange={(motorA) => typeIn({ motorA })} />
            {plate === undefined && (
              <>
                <Num label="Efficiency" dp={2} min={0} value={rest.eff} placeholder={plain(eff, 2)} hint="0.85 is 85 %" onChange={(x) => typeIn({ eff: x === undefined ? undefined : x > 1 ? x / 100 : x })} />
                <Num label="Power factor" dp={2} min={0} value={rest.motorPf} placeholder={plain(pf, 2)} onChange={(motorPf) => typeIn({ motorPf })} />
                <Num label="Volts, line to neutral" className="span2" unit="V" dp={0} min={0} value={rest.u0} placeholder={plain(f.u0, 0)} onChange={(u0) => typeIn({ u0 })} />
              </>
            )}
          </div>
          <Toggle label="Three-phase" checked={three} onChange={(x) => typeIn({ three: x })} />
          <div className="field">
            <label>How it starts</label>
            <Seg value={start} onChange={(x) => typeIn({ start: x, times: undefined })} options={(Object.keys(STARTS) as (keyof typeof STARTS)[]).map((x) => ({ value: x, label: STARTS[x].label }))} />
          </div>
          <Num label="Starting current, times full load" unit="×" dp={1} min={1} value={rest.times} placeholder={plain(times)} hint="Off its plate or its sheet: often 6 to 8 straight on, 2 to 3 in star-delta, 2 to 4 with a soft start" onChange={(x) => typeIn({ times: x })} />
          <Small>Grey figures are only a guess at a usual motor. Its plate has the right ones.</Small>
        </>
      }
      answer={
        <Answer
          figs={[
            { label: three ? 'Full load, each phase' : 'Full load', n: plain(run), unit: 'A' },
            { label: 'Starting', n: plain(starting, 0), unit: 'A' },
          ]}
        >
          {pick ? `A ${pick.curve}${pick.rating} is sure to let it start.` : 'No breaker of these ratings is sure to let it start: use a motor-rated fuse, or start it more gently.'}
        </Answer>
      }
    >
      <Steps>
        <Step on icon={<Cable size={18} />} label={`Size a cable for ${plain(run)} A`} say={pick && `On a ${pick.curve}${pick.rating}`} onClick={() => sizeFor(run, 'motor', { three, ...(pick ? { type: 'MCB', curve: pick.curve as Curve, rating: pick.rating } : {}) })} />
        <ToDemand load={{ sort: sortOf('motor', !!rest.shop), name: rest.motorKw === undefined && plate !== undefined ? 'Motor' : `${plain(kw, 2)} kW motor`, amps: Number(run.toFixed(1)), n: 1 }} />
      </Steps>
      <Sums
        rows={[
          plate === undefined && [`What it takes in: ${plain(kw, 2)} kW ÷ ${plain(eff, 2)}`, `${plain(kw / eff, 2)} kW`],
          plate === undefined && [`I = P ÷ ${under(three && '3', 'U0', 'cos φ')}: ${plain((kw / eff) * 1000, 0)} ÷ ${under(three && '3', plain(f.u0, 0), plain(pf, 2))}`, `${plain(run)} A`],
          [`Starting: ${plain(times)} × ${plain(run)} A`, `${plain(starting, 0)} A`],
        ]}
      />
      <Sums title="Smallest breaker that holds while it starts" rows={holds.map((x) => [`Type ${x.curve}: may trip from ${TRIPS[x.curve][0]} times its rating`, x.rating ? `${x.curve}${x.rating}` : 'none'])} />
      <Small>
        Where a breaker may trip at once is from BS EN 60898. The cable has to carry at least the full-load current (552.1.1), and a motor over 0.37 kW has to have its own protection against overload (552.1.2).
      </Small>
    </Calc>
  )
}
