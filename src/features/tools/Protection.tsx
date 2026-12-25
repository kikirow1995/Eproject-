// The highest Zs for a device, fault current at the end of a cable, and the smallest earth for a fault.

import { Cable, Shield, TrendingDown } from 'lucide-react'
import { CABLE_TYPE, MEASURED_ZS_FACTOR, OCPD_TYPE, STANDARD, adiabaticCsa, maxZs, maxZsRcd, noZs } from '../../elec/bs7671'
import { sizeText } from '../../elec/cables'
import { faultAlong } from '../../elec/tools'
import { Num, Seg, Select, fmtOhm } from '../../ui/kit'
import { limitOhm } from '../Reading'
import { typeIn, useFigures } from './figures'
import { deviceText, type Sum } from './job'
import { Answer, CableBoxes, Calc, DeviceBoxes, EarthingBox, Fig, FromRow, Greys, KindBox, LengthBox, PhaseToggle, Small, SpurBox, Step, Steps, Sums, UseOn } from './parts'
import { openCalc, useSum } from './use'

const plain = (n: number, dp = 1) => String(Number(n.toFixed(dp)))
const percent = `${Math.round(MEASURED_ZS_FACTOR * 100)} %`
const RCDS = [10, 30, 100, 300, 500]

export function HighestZs() {
  const s = useSum()
  const { f, r, c } = s
  const { rest } = useFigures()
  // a sub-main may take five seconds, and so may a big circuit with nothing plugged into it
  const slow = rest.slow ?? r.time === 5
  const d = OCPD_TYPE[f.type]
  const z = maxZs(c.ocpd, slow ? 5 : 0.4, f.u0)
  const read = z === undefined ? undefined : Math.round(z * MEASURED_ZS_FACTOR * 100) / 100
  const got = rest.zsAt
  const tt = f.earthing === 'TT'
  const rcd = maxZsRcd(f.idn)
  const cols = d.curves ?? ([0.4, 5] as const)
  return (
    <Calc
      boxes={
        <>
          <FromRow />
          <div className="grid c2">
            <DeviceBoxes s={s} auto={false} />
          </div>
          <Seg
            value={slow ? '5' : '0.4'}
            onChange={(x) => typeIn({ slow: x === '5' })}
            options={[
              { value: '0.4', label: 'Off in 0.4 s' },
              { value: '5', label: 'in 5 s' },
            ]}
          />
          <div className="grid c2">
            <Num label="Zs you read" unit="Ω" value={got} dp={2} min={0} placeholder="to check it" onChange={(zsAt) => typeIn({ zsAt })} />
            <Fig s={s} at="u0" label="Volts, line to neutral" unit="V" dp={0} />
          </div>
        </>
      }
      answer={
        <Answer
          figs={
            z === undefined
              ? [{ label: deviceText(c.ocpd), n: 'Not given' }]
              : [
                  { label: `Most on a ${deviceText(c.ocpd)}`, n: limitOhm(z), unit: 'Ω' },
                  { label: `May read (${percent})`, n: limitOhm(read), unit: 'Ω', status: got !== undefined && got > read! ? 'fail' : undefined },
                ]
          }
          status={got === undefined || read === undefined ? undefined : got <= read ? 'pass' : 'fail'}
        >
          {got !== undefined && read !== undefined
            ? got <= read
              ? `${fmtOhm(got)} Ω is within it.`
              : `${fmtOhm(got)} Ω is over it${got <= rcd ? `, but within the ${rcd} Ω for a ${f.idn} mA RCD` : ''}.`
            : z === undefined
              ? noZs(f)
                ? 'The tables have none for this one. Type in the maker’s figure.'
                : 'The tables have no figure for this one: it cannot be relied on to clear a fault in that time.'
              : `To trip in ${slow ? 5 : 0.4} s with the cable at its working heat. The second is for a reading taken cold.`}
          {tt && ` On a TT supply it is the RCD that counts: ${rcd} Ω for ${f.idn} mA.`}
        </Answer>
      }
    >
      <Steps>
        <UseOn s={s} anywhere={false} />
        <Step icon={<TrendingDown size={18} />} label="How far can a cable go on it?" say="By its Zs and its volt drop" onClick={() => openCalc('drop')} />
      </Steps>
      <div className="work">
        <b>By an RCD: 50 ÷ IΔn</b>
        <div className="calc-rcds">
          {RCDS.map((mA) => (
            <button key={mA} className={mA === f.idn ? 'on' : ''} aria-pressed={mA === f.idn} onClick={() => typeIn({ idn: mA }, f.kind)}>
              <small>{mA} mA</small>
              <b className="mono">{maxZsRcd(mA)} Ω</b>
            </button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="tbl calc-tbl calc-zs">
          <thead>
            <tr>
              <th className="num">Rating</th>
              {cols.map((x) => (
                <th key={x} className="num">
                  {typeof x === 'string' ? `Type ${x}` : `${x} s`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.ratings.map((rating) => (
              <tr key={rating}>
                <td className="num bold">{rating} A</td>
                {cols.map((x) => {
                  const curve = typeof x === 'string' ? x : f.curve
                  const secs = typeof x === 'string' ? (slow ? 5 : 0.4) : x
                  const q = maxZs({ type: f.type, curve, rating, ka: 6 }, secs, f.u0)
                  const on = rating === f.rating && (typeof x === 'string' ? x === f.curve : (x === 5) === slow)
                  return (
                    <td key={x} className="num">
                      <button className={`calc-cell ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => (typeIn({ rating, curve }, f.kind), typeof x !== 'string' && typeIn({ slow: x === 5 }))}>
                        <b>{fmtOhm(q)}</b>
                        <small>{fmtOhm(q === undefined ? undefined : q * MEASURED_ZS_FACTOR)}</small>
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Small>
        The bold figure is the maximum Zs in ohms with the conductors at their working heat (Cmin 0.95). Under it is {percent} of that, to compare with a reading taken cold. Types B and C trip at the same current for 0.4 s and 5 s; type D may take twice the Zs where 5 s is allowed. 0.4 s is for final circuits up to 32 A, and up to 63 A with sockets on them; 5 s is for sub-mains and other final circuits. On a TT supply it is 0.2 s and 1 s. RCD figures keep the touch voltage under 50 V, and are for the RCD only: an electrode over 200 Ω may not stay steady. Confirm against Tables 41.2–41.4 of {STANDARD}.
      </Small>
    </Calc>
  )
}

/** How far from its board a fault on it can be, metres of cable that carry it out and back: a quarter of the way round for a ring. */
const reach = ({ f }: Sum) => (f.ring ? f.length / 4 + f.spur : f.length)

export function FaultCurrent() {
  const s = useSum()
  const { f, v } = s
  const phases = f.three ? 3 : 1
  const metres = reach(s)
  const end = faultAlong(f.ipf, metres, f.csa, phases, f.u0)
  const source = f.ipf > 0 ? f.u0 / f.ipf : 0
  const enough = (kA: number) => [6, 10, 16, 25, 36, 50, 80].find((x) => x >= kA)
  const line = ((f.three ? 1 : 2) * metres * s.r.r1m) / 1000
  // by the loop to earth, where there is a Ze to go by
  const toEarth = f.earthing !== 'TT' && s.r.zdb > 0 ? f.u0 / (s.r.zdb + (metres * (s.r.r1m + s.r.r2m)) / 1000) / 1000 : undefined
  const k = (n: number) => (n >= 9.95 ? n.toFixed(1) : n.toFixed(2))
  return (
    <Calc
      boxes={
        <>
          <FromRow />
          <div className="grid c2">
            <Fig s={s} at="ipf" label="Fault current at the start" unit="kA" none={f.ipf ? undefined : 'read or ask'} hint={v.ipf === undefined && f.ipf ? 'From Ze' : undefined} />
            <Fig s={s} at="ze" label="or Ze there" unit="Ω" />
            <EarthingBox s={s} className="span2" />
            <KindBox s={s} />
            <CableBoxes s={s} auto={false} method={false} />
            <LengthBox s={s} />
            <SpurBox s={s} />
            <Fig s={s} at="u0" label="Volts, line to neutral" unit="V" dp={0} className={f.ring ? 'span2' : ''} />
          </div>
          <PhaseToggle s={s} />
          <Greys s={s} />
        </>
      }
      answer={
        <Answer
          figs={[
            { label: 'At the far end', n: end ? k(end) : '—', unit: end ? 'kA' : undefined },
            { label: 'At the start', n: f.ipf ? k(f.ipf) : '—', unit: f.ipf ? 'kA' : undefined },
          ]}
        >
          {end ? `${enough(f.ipf) ? `A device marked ${enough(f.ipf)} kA or more will do at the start` : 'It wants a device marked over 80 kA at the start'}${enough(end) && enough(end) !== enough(f.ipf) ? `, and ${enough(end)} kA at the far end` : ''}.` : 'Type in the fault current at the start. On a TT supply Ze says nothing about it.'}
        </Answer>
      }
    >
      <Steps>
        <Step icon={<Shield size={18} />} label="Is its earth big enough?" say="The smallest earth for a fault on it" onClick={() => openCalc('earth')} />
        <Step icon={<Cable size={18} />} label="Check its size, volt drop and Zs" onClick={() => openCalc('cable')} />
        <UseOn s={s} anywhere={false} />
      </Steps>
      {end > 0 && (
        <Sums
          title={f.three ? 'Between three lines' : 'Line to neutral'}
          rows={[
            [`In the way at the start: ${f.u0} V ÷ ${k(f.ipf)} kA`, `${fmtOhm(source / 1000, 3)} Ω`],
            [`In the cable${f.ring ? ', a quarter of the way round' : ''}: ${f.three ? '' : '2 × '}${plain(metres)} m × ${s.r.r1m} mΩ/m`, `${fmtOhm(line, 3)} Ω`],
            [`${f.u0} V ÷ ${fmtOhm(source / 1000 + line, 3)} Ω`, `${k(end)} kA`],
          ]}
        />
      )}
      {toEarth !== undefined && <Sums title="Line to earth" rows={[[`${f.u0} V ÷ (${fmtOhm(s.r.zdb)} + R1+R2 ${fmtOhm((metres * (s.r.r1m + s.r.r2m)) / 1000)})`, `${k(toEarth)} kA`]]} />}
      <Small>
        With the cable cold, as it is when a fault starts, which is when most flows. From Ze alone, a fault between three lines is taken as twice the one to neutral or earth, as the On-Site Guide does; a figure from the supplier or a reading is better. 434.5.1: a device has to be able to break what can flow where it is.
      </Small>
    </Calc>
  )
}

const K: { value: number; label: string }[] = [
  { value: 115, label: '115 — copper, 70 °C thermoplastic, in cable' },
  { value: 143, label: '143 — copper, 70 °C, separate conductor' },
  { value: 100, label: '100 — copper, 90 °C thermoplastic, in cable' },
  { value: 143.1, label: '143 — copper, 90 °C thermosetting, in cable' },
  { value: 176, label: '176 — copper, 90 °C thermosetting, separate' },
  { value: 51, label: '51 — steel wire armour, 70 °C' },
  { value: 46, label: '46 — steel wire armour, 90 °C' },
]
const MADE = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120]

export function EarthSize() {
  const s = useSum()
  const { f, r } = s
  const { rest } = useFigures()
  const breaker = !OCPD_TYPE[f.type].fuse
  const cable = CABLE_TYPE[f.cable]
  // the one figure that comes out the same for two of them is told apart by its decimal
  const k = rest.k ?? (cable.k === 143 && cable.temp === 90 ? 143.1 : cable.k)
  const zs = rest.zsAt || r.zsDesign
  const secs = rest.secs || (breaker ? 0.1 : r.within)
  const i = zs > 0 ? f.u0 / zs : 0
  const least = adiabaticCsa(i, secs, k)
  const next = MADE.find((x) => x >= least - 1e-9)
  const ok = f.cpc >= least - 0.005
  return (
    <Calc
      boxes={
        <>
          <FromRow />
          <div className="grid c2">
            <Num label="Zs where the fault is" unit="Ω" value={rest.zsAt} dp={2} min={0} placeholder={fmtOhm(r.zsDesign)} hint={rest.zsAt === undefined ? 'At the far end of the circuit' : undefined} onChange={(zsAt) => typeIn({ zsAt })} />
            <Num label="Time to disconnect" unit="s" value={rest.secs} dp={2} min={0} placeholder={plain(secs, 2)} hint={rest.secs === undefined ? (breaker ? 'The longest a breaker takes to trip at once' : 'The most it may take') : undefined} onChange={(x) => typeIn({ secs: x })} />
            <Fig s={s} at="u0" label="Volts, line to neutral" unit="V" dp={0} className="span2" />
            <Select label="k, for the earth" className="span2" value={k} onChange={(x) => typeIn({ k: x })} options={K} />
            <CableBoxes s={s} auto={false} method={false} />
          </div>
          <Greys s={s} />
        </>
      }
      answer={
        <Answer
          figs={[
            { label: 'Smallest earth', n: least.toFixed(2), unit: 'mm²' },
            { label: 'Next size made', n: next ?? '> 120', unit: 'mm²' },
          ]}
          status={ok ? 'pass' : 'fail'}
          chip={ok ? 'Big enough' : 'Too small'}
        >
          The {f.cpc} mm² earth of {sizeText({ type: f.cable, csa: f.csa, cpc: f.cpc })} {cable.short} is {ok ? 'big enough' : 'too small'} for {Math.round(i)} A in {plain(secs, 2)} s.
        </Answer>
      }
    >
      <Steps>
        <UseOn s={s} anywhere={false} />
        <Step icon={<Cable size={18} />} label="Check its size, volt drop and Zs" onClick={() => openCalc('cable')} />
      </Steps>
      <Sums
        rows={[
          [`Fault current I = U0 ÷ Zs: ${f.u0} ÷ ${fmtOhm(zs)}`, `${Math.round(i)} A`],
          [`S = √(I² t) ÷ k: √(${Math.round(i)}² × ${plain(secs, 2)}) ÷ ${Math.floor(k)}`, `${least.toFixed(2)} mm²`],
          r.cpcMin !== undefined && breaker && [`For a fault right at the board, on a ${deviceText(s.c.ocpd)}`, `${r.cpcMin.toFixed(2)} mm²`],
        ]}
      />
      <Small>
        Regulation 543.1.3. Take the time from the curves of the device for the fault current shown. More flows close to the board, where the maker’s let-through energy (I²t) is what counts for a breaker.
      </Small>
    </Calc>
  )
}

