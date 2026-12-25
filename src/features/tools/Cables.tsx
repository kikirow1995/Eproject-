// Cable size, volt drop and the longest run, a ring main, and what a run of cable reads.

import { ClipboardPen, RulerDimensionLine, TrendingDown, Wand2 } from 'lucide-react'
import { useMemo } from 'react'
import { MEASURED_ZS_FACTOR, R20, ambientResistanceFactor, isOpen, lengthFrom, maxZs, maxZsRcd, tempFactor, CABLE_TYPE } from '../../elec/bs7671'
import { sizeText } from '../../elec/cables'
import { recordReading } from '../../elec/readings'
import { ringChecks, ringOf, ringSum } from '../../elec/ring'
import { readOnly, useStore } from '../../model/store'
import { Num, Seg, fmtOhm } from '../../ui/kit'
import { Issues, Working } from '../CircuitEditor'
import { limitOhm } from '../Reading'
import { setKind, typeIn, useFigures } from './figures'
import { deviceText, insteadOf, nameOf, reaches, type Sum } from './job'
import { Answer, CableBoxes, Calc, Conditions, DeviceBoxes, Fig, FromRow, Greys, KindBox, LengthBox, LoadBoxes, MakeIt, RcdBoxes, Small, SpurBox, Step, Steps, Sums, SupplyBoxes, UseOn } from './parts'
import { openCalc, useSum } from './use'

const size = ({ f }: Pick<Sum, 'f'>) => sizeText({ type: f.cable, csa: f.csa, cpc: f.cpc })
const plain = (n: number | undefined, dp = 1) => (n === undefined || !isFinite(n) ? '—' : String(Number(n.toFixed(dp))))
const fixed = (n: number | undefined, dp = 2) => (n === undefined || !isFinite(n) ? '—' : n.toFixed(dp))

/** Everything there is to say about the circuit, for the ones that size it. */
const CircuitBoxes = ({ s }: { s: Sum }) => (
  <>
    <FromRow />
    <div className="grid c2">
      <KindBox s={s} />
      <LoadBoxes s={s} />
      <LengthBox s={s} className={s.f.ring ? '' : 'span2'} />
      <SpurBox s={s} className="span2" />
      <DeviceBoxes s={s} />
    </div>
    <RcdBoxes s={s} />
    <div className="grid c2">
      <CableBoxes s={s} />
    </div>
    <Conditions s={s} />
    <SupplyBoxes s={s} />
    <Greys s={s} />
  </>
)

/** What would do, where what is there will not: a bigger cable, or a bigger device along with it. */
function Instead({ s }: { s: Sum }) {
  const k = useFigures()
  const job = useStore((x) => x.project)
  const other = useMemo(() => insteadOf(k, job, s), [k, job, s])
  if (!other) return null
  const { put, sum } = other
  const device = deviceText(sum.c.ocpd)
  return <Step icon={<Wand2 size={18} />} label={`Try ${size(sum)}${put.rating === 0 ? ` on a ${device}` : ''}`} say={put.rating === 0 ? `What suits ${plain(sum.r.Ib)} A` : 'The smallest of this cable that will do'} onClick={() => typeIn(put, s.f.kind)} />
}

export function CableSize() {
  const s = useSum()
  const { f, r } = s
  const none = s.auto && !s.best
  const small = !f.ring && r.Ib > s.c.ocpd.rating
  return (
    <Calc
      boxes={<CircuitBoxes s={s} />}
      answer={
        <Answer
          figs={[{ label: s.auto ? 'Smallest that will do' : 'This cable', n: none ? 'None' : size(s).replace(' mm²', ''), unit: none ? undefined : 'mm²' }]}
          status={r.status}
          facts={[
            { label: 'Carries', n: plain(r.Iz), unit: 'A', status: small && (r.Iz ?? 0) >= s.c.ocpd.rating ? undefined : r.checks.capacity },
            { label: 'Volt drop', n: fixed(r.vdPct), unit: '%', status: r.checks.vd },
            { label: 'Zs', n: fmtOhm(r.zsDesign), unit: 'Ω', status: r.checks.zs },
          ]}
        >
          {none ? 'No size of this cable will do. ' : ''}
          {small ? `A ${deviceText(s.c.ocpd)} is too small for ${plain(r.Ib)} A, whatever the cable. ` : ''}
          {none ? `These are the figures for the biggest, ${size(s)}.` : small ? '' : `${CABLE_TYPE[f.cable].short} on a ${deviceText(s.c.ocpd)}, ${f.ring ? `${plain(f.length)} m round` : `for ${plain(r.Ib)} A over ${plain(f.length)} m`}`}
        </Answer>
      }
    >
      <Steps>
        <Instead s={s} />
        <UseOn s={s} />
        <MakeIt s={s} />
        <Step icon={<TrendingDown size={18} />} label="How far can it go?" say="The longest run for each size" onClick={() => openCalc('drop')} />
        {f.ring && <Step icon={<RulerDimensionLine size={18} />} label="What should it read?" say="r1, rn and r2, and at each socket" onClick={() => openCalc('ring')} />}
      </Steps>
      {!!r.issues.length && <Issues r={r} plain />}
      <Working r={r} />
    </Calc>
  )
}

export function LongestRun() {
  const s = useSum()
  const { f, r } = s
  const all = reaches(s)
  const end = (x: { drop?: number; zs?: number }) => Math.min(x.drop ?? Infinity, x.zs ?? Infinity)
  const own = all.find((x) => x.csa === f.csa)
  const far = own ? end(own) : Infinity
  const m = (n: number | undefined) => (n === undefined || !isFinite(n) ? '—' : `${Math.floor(n + 1e-6)} m`)
  const loop = f.ring ? ' round' : ''
  return (
    <Calc
      boxes={<CircuitBoxes s={s} />}
      answer={
        <Answer
          figs={[
            { label: `Volt drop at ${plain(f.length)} m${loop}`, n: fixed(r.vdPct), unit: '%', status: r.checks.vd },
            { label: `Longest run${loop}`, n: isFinite(far) ? Math.floor(far + 1e-6) : '—', unit: isFinite(far) ? 'm' : undefined, status: isFinite(far) && far < f.length ? 'fail' : undefined },
          ]}
          status={r.checks.vd}
          chip={r.checks.vd === 'open' ? 'No length' : undefined}
        >
          {size(s)} {CABLE_TYPE[f.cable].short} loses {fixed(r.vd)} V{f.before > 0 && `, on top of the ${plain(f.before, 2)} % lost before its board`}. The most is {r.vdLimit} %, {fixed((r.vdLimit / 100) * f.u0, 1)} V.{isFinite(far) && own && ` ${(own.zs ?? Infinity) < (own.drop ?? Infinity) ? 'Zs' : 'Volt drop'} is what stops it at ${m(far)}.`}
        </Answer>
      }
    >
      <Steps>
        <Instead s={s} />
        <UseOn s={s} />
        <MakeIt s={s} />
      </Steps>
      <div className="table-wrap">
        <table className="tbl calc-tbl">
          <thead>
            <tr>
              <th>Size</th>
              <th className="num">Volt drop</th>
              <th className="num">Zs</th>
              <th className="num">Longest</th>
            </tr>
          </thead>
          <tbody>
            {all.map((x) => (
              <tr key={x.csa} className={`click ${x.csa === f.csa ? 'calc-this' : ''}`} onClick={() => typeIn({ csa: x.csa, cpc: x.cpc }, f.kind)}>
                <td>
                  <button className="calc-pick" aria-pressed={x.csa === f.csa}>
                    {sizeText({ type: f.cable, csa: x.csa, cpc: x.cpc })}
                  </button>
                </td>
                {x.carries ? (
                  <>
                    <td className="num muted">{m(x.drop)}</td>
                    <td className="num muted">{m(x.zs)}</td>
                    <td className="num bold">{m(end(x))}</td>
                  </>
                ) : (
                  <td className="num faint" colSpan={3}>
                    too small for {f.ring ? 'a ring' : `${s.c.ocpd.rating} A`}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Small>
        Volt drop from the mV/A/m tables of Appendix 4, for a load of {plain(r.Ib)} A at the far end. {VD_SAYS} Zs is held to the most its {deviceText(s.c.ocpd)} may have by itself: an RCD would let it go further.
      </Small>
    </Calc>
  )
}
const VD_SAYS = 'Appendix 4 gives 3 % for lighting and 5 % for anything else, from the start of the installation.'

/** What a ring reads, end to end and at its sockets: by its length, or from what was read on it. */
export function RingMain() {
  const s = useSum('ring')
  const { f, r } = s
  const { kind, rest } = useFigures()
  const p = useStore((x) => x.project)
  const looking = useStore(readOnly)
  const at = ambientResistanceFactor(f.cold)
  const r1m = (R20[f.csa] ?? 0) * at
  const r2m = (R20[f.cpc] ?? 0) * at
  const ratio = r2m / (r1m || 1)
  const want = ringOf(f.length, f.csa, f.cpc, f.spur || undefined, at)
  const x = { r1: s.v.r1, rn: s.v.rn, r2: s.v.r2 }
  const read = x.r1 !== undefined || x.rn !== undefined || x.r2 !== undefined
  // what has not been read follows from what has
  const r1 = x.r1 ?? x.rn ?? (x.r2 !== undefined ? x.r2 / (ratio || 1) : want.r1)
  const t = { r1, rn: x.rn ?? r1, r2: x.r2 ?? (read ? r1 * ratio : want.r2) }
  const open = isOpen(t.r1) || isOpen(t.rn) || isOpen(t.r2)
  const sum = ringSum(t, { m: f.spur, r1m, r2m })
  const zs = r.zdb + sum.spurLe
  // on a TT supply it is the RCD that disconnects, and there is nothing to take off for the heat
  const byRcd = f.earthing === 'TT' && !!r.rcd?.idn
  const max = byRcd ? maxZsRcd(r.rcd!.idn!) : maxZs(s.c.ocpd, 0.4, f.u0)
  const lim = max === undefined || byRcd ? max : max * MEASURED_ZS_FACTOR
  const o = (n: number) => (open ? '—' : fmtOhm(n))
  const checks = ringChecks({ r1: x.r1, rn: x.rn ?? x.r1, r2: x.r2 }, f.csa, f.cpc).filter((q) => q.code !== 'ring-expect' && (q.code !== 'ring-agree' || x.rn !== undefined))
  const typed = (['r1', 'rn', 'r2'] as const).filter((q) => rest[q] !== undefined && rest[q] !== s.had?.read?.[q])
  const write = () => {
    const c = s.of!
    const st = useStore.getState()
    st.mutate((d) => typed.forEach((q) => recordReading(d, c.id, q, rest[q])))
    st.toastUndo(`Written down for ${nameOf(p!, c)}`)
  }
  return (
    <Calc
      boxes={
        <>
          <FromRow ring />
          <div className="grid c2">
            <LengthBox s={s} />
            <SpurBox s={s} />
            <CableBoxes s={s} auto={false} method={false} />
          </div>
          <div className="section-title calc-title">What you read, end to end</div>
          <div className="grid c3 calc-three">
            {(['r1', 'rn', 'r2'] as const).map((q) => (
              <Num key={q} label={{ r1: 'r1 line', rn: 'rn neutral', r2: 'r2 earth' }[q]} unit="Ω" value={s.v[q]} dp={2} min={0} placeholder={fmtOhm(want[q])} onChange={(v) => typeIn({ [q]: v }, 'ring')} />
            ))}
          </div>
          <Small>
            The grey figures are what {plain(f.length)} m of {size(s)} should read. Leave the boxes empty to go by the length.
          </Small>
          <div className="section-title calc-title">What it is on</div>
          <div className="grid c2">
            <DeviceBoxes s={s} />
            <Fig s={s} at="ze" label="Ze, or Zdb at its board" unit="Ω" />
            <Fig s={s} at="cold" label="Temperature when tested" unit="°C" dp={1} />
          </div>
        </>
      }
      answer={
        <Answer
          figs={[
            { label: 'R1+R2 at every socket', n: o(sum.le), unit: open ? undefined : 'Ω' },
            { label: 'Zs at the furthest', n: o(zs), unit: open ? undefined : 'Ω', status: lim !== undefined && zs > lim ? 'fail' : undefined },
          ]}
          status={open ? 'fail' : lim === undefined ? 'warn' : zs > lim ? 'fail' : 'pass'}
          chip={open ? 'Open' : lim === undefined ? 'Not checked' : undefined}
        >
          {read ? 'From your readings' : 'From the length'}, with the ends joined across. Line to neutral should read {o(sum.ln)} Ω.
        </Answer>
      }
    >
      <Steps>
        {s.of && !looking && !!typed.length && <Step on icon={<ClipboardPen size={18} />} label={`Write ${typed.join(', ').replace(/, (?=[^,]*$)/, ' and ')} down for ${nameOf(p!, s.of)}`} say="In its test results" onClick={write} />}
        <UseOn s={s} anywhere={false} />
        <Step icon={<TrendingDown size={18} />} label="Check its cable and volt drop" say={`${plain(r.Iz)} A a leg, ${fixed(r.vdPct)} % volt drop`} onClick={() => (kind !== 'ring' && setKind('ring'), openCalc('cable'))} />
      </Steps>
      <Sums
        title="At every socket, ends joined across"
        rows={[
          [`Line to neutral: (${fmtOhm(t.r1)} + ${fmtOhm(t.rn)}) ÷ 4`, `${o(sum.ln)} Ω`],
          [`Line to earth, which is R1+R2: (${fmtOhm(t.r1)} + ${fmtOhm(t.r2)}) ÷ 4`, `${o(sum.le)} Ω`],
          !!f.spur && [`At the end of the ${plain(f.spur)} m spur: line to neutral, line to earth`, `${o(sum.spurLn)} Ω, ${o(sum.spurLe)} Ω`],
          [`R1+R2 when it is hot, at 70 °C`, `${o((sum.spurLe / at) * tempFactor(70))} Ω`],
        ]}
      />
      <Sums
        title="Zs at the furthest socket"
        rows={[
          [`Zdb ${fmtOhm(r.zdb)} + (R1+R2) ${o(sum.spurLe)}`, `${o(zs)} Ω`],
          [lim === undefined ? 'There is no maximum in the tables for this device' : byRcd ? `Most by a ${r.rcd!.idn} mA RCD` : `Most it may read: ${Math.round(MEASURED_ZS_FACTOR * 100)} % of the ${fmtOhm(max)} Ω in the tables`, lim === undefined ? '—' : `${limitOhm(lim)} Ω`],
        ]}
      />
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
              About <b className="mono">{(lengthFrom(t.r1, f.csa) / at).toFixed(0)} m</b> of {f.csa} mm² round the ring.
            </div>
          )}
        </div>
      )}
      <Small>
        A ring is fed both ways round, so its sockets read a quarter of the two conductors in series. For {size(s)}, r2 should be about {ratio.toFixed(2)} × r1.
      </Small>
    </Calc>
  )
}

/** What a run of cable reads, or how long it is from what it read. */
export function RunOhms() {
  const { kind, rest } = useFigures()
  const s = useSum(kind === 'ring' ? 'other' : undefined)
  const { f, v } = s
  const at = ambientResistanceFactor(f.cold)
  const [r1m, r2m] = [R20[f.csa] ?? 0, R20[f.cpc] ?? 0]
  const earth = rest.reads === 'earth'
  const per = (earth ? r2m : r1m + r2m) * at
  const ohms = (per * f.length) / 1000
  const hot = CABLE_TYPE[f.cable].temp
  const o = (mPerM: number, by = at) => `${fmtOhm((mPerM * by * f.length) / 1000, 3)} Ω`
  return (
    <Calc
      boxes={
        <>
          <FromRow ring={false} />
          <div className="grid c2">
            <CableBoxes s={s} auto={false} method={false} />
          </div>
          <Seg
            value={earth ? 'earth' : 'both'}
            onChange={(reads) => typeIn({ reads })}
            options={[
              { value: 'both', label: 'R1+R2 at the far end' },
              { value: 'earth', label: 'R2 on its own' },
            ]}
          />
          <div className="grid c2">
            <LengthBox s={s} />
            <Num label={earth ? 'or R2 as you read it' : 'or R1+R2 as you read it'} unit="Ω" dp={3} min={0} value={v.length === undefined ? undefined : ohms} placeholder={fmtOhm(ohms, 2)} onChange={(x) => typeIn({ length: x === undefined || !per ? undefined : Math.round((x / per) * 10_000) / 10 }, f.kind)} />
            <Fig s={s} at="cold" label="Temperature when tested" unit="°C" dp={1} className="span2" />
          </div>
          <Greys s={s} />
        </>
      }
      answer={
        <Answer
          figs={[
            { label: earth ? 'R2 should read' : 'R1+R2 should read', n: fmtOhm(ohms), unit: 'Ω' },
            { label: 'For a run of', n: plain(f.length), unit: 'm' },
          ]}
        >
          {size(s)} copper at {plain(f.cold)} °C, with the leads nulled.
        </Answer>
      }
    >
      <Steps>
        <UseOn s={s} anywhere={false} />
        <Step icon={<TrendingDown size={18} />} label="Check its Zs and volt drop" say="With what it is on, and the load at the end of it" onClick={() => (kind === 'ring' && setKind('other'), openCalc('cable'))} />
        <Step icon={<RulerDimensionLine size={18} />} label="It is a ring main" say="r1, rn and r2 end to end, and a quarter of the way round at each socket" onClick={() => openCalc('ring')} />
      </Steps>
      <Sums
        rows={[
          [`R1, line: ${r1m} mΩ/m`, o(r1m)],
          [`R2, earth: ${r2m} mΩ/m`, o(r2m)],
          ['R1+R2', o(r1m + r2m)],
          [`R1+R2 when it is hot, at ${hot} °C (× ${tempFactor(hot)})`, o(r1m + r2m, tempFactor(hot))],
        ]}
      />
      <Small>
        Copper at 20 °C{at === 1 ? '' : `, × ${at.toFixed(2)} for ${plain(f.cold)} °C`}. A cold cable reads a little less, a warm one a little more: On-Site Guide, Appendix I.
      </Small>
    </Calc>
  )
}
