// Earth electrodes, conduit and trunking, LED drivers, and batteries for emergency lights.

import { Cable, ClipboardPen, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { curveFor, maxZsRcd } from '../../elec/bs7671'
import { reworkZs } from '../../elec/readings'
import { CORES, CORE, MOST_RODS, SOILS, TRIPS, batteryAh, batteryHours, conduitTooLong, electrodeTest, inConduit, inTrunking, rodOhms, startsOn, type Core1, type Curve } from '../../elec/tools'
import { readOnly, useStore } from '../../model/store'
import { Num, Seg, Select, Toggle } from '../../ui/kit'
import { setKind, takeBack, typeIn, useFigures } from './figures'
import { coresOf, nameOf, together } from './job'
import { Answer, Calc, PickCircuit, Small, Step, Steps, Sums } from './parts'
import { openCalc } from './use'

const plain = (n: number, dp = 1) => String(Number(n.toFixed(dp)))
/** Ohms as they are written down: hundreds of them have no use for a decimal. */
const ohmText = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2))

// ───────────────────────── Earth electrode ─────────────────────────

const RODS = [
  { value: 9.5, label: '9.5 mm (⅜ inch)' },
  { value: 12.7, label: '12.7 mm (½ inch)' },
  { value: 14.2, label: '14.2 mm (⅝ inch)' },
  { value: 17.2, label: '17.2 mm (¾ inch)' },
]

export function Electrode() {
  const { rest } = useFigures()
  const p = useStore((s) => s.project)
  const looking = useStore(readOnly)
  const test = !!rest.readRod
  const soil = rest.soil || 100
  const known = SOILS.some((x) => x.ohm === soil)
  const [own, setOwn] = useState(!known)
  const long = rest.rod || 2.4
  const thick = rest.thick || 14.2
  const rods = Math.min(MOST_RODS, Math.max(1, Math.round(rest.rods || 1)))
  const apart = rest.apart || long
  const read = electrodeTest([rest.ra1, rest.ra2, rest.ra3])
  const ohms = test ? read?.ohms : rodOhms(soil, long, thick, rods, apart)
  const idn = rest.idnRod || 30
  const most = maxZsRcd(idn)
  const ra = ohms === undefined ? undefined : Number(ohmText(ohms))
  // a job has a place for it where the earth is a rod
  const rodded = p?.supply.earthing === 'TT' || p?.supply.earthing === 'IT'
  const had = p?.supply.electrodeRa
  const down = ohms === undefined ? undefined : Number(ohms.toFixed(1))
  const rcd = <Select label="RCD it works with" value={idn} onChange={(x) => typeIn({ idnRod: x })} options={[30, 100, 300, 500].map((x) => ({ value: x, label: `${x} mA` }))} />
  const write = () => {
    const st = useStore.getState()
    st.mutate((d) => {
      d.supply.electrodeRa = down
      reworkZs(d)
    })
    st.toastUndo(`The electrode is written down as ${down} Ω`)
  }
  return (
    <Calc
      boxes={
        <>
          <Seg
            value={test ? 'test' : 'plan'}
            onChange={(x) => typeIn({ readRod: x === 'test' || undefined })}
            options={[
              { value: 'plan', label: 'What a rod comes to' },
              { value: 'test', label: 'Three readings' },
            ]}
          />
          {test ? (
            <div className="grid c3 calc-three">
              <Num label="In the middle" unit="Ω" dp={2} min={0} value={rest.ra1} onChange={(ra1) => typeIn({ ra1 })} />
              <Num label="Moved closer" unit="Ω" dp={2} min={0} value={rest.ra2} onChange={(ra2) => typeIn({ ra2 })} />
              <Num label="Moved away" unit="Ω" dp={2} min={0} value={rest.ra3} onChange={(ra3) => typeIn({ ra3 })} />
            </div>
          ) : (
            <div className="grid c2">
              <Select
                label="Ground"
                className={own ? '' : 'span2'}
                value={own ? 0 : soil}
                onChange={(x) => (setOwn(!x), x && typeIn({ soil: x }))}
                options={[...SOILS.map((x) => ({ value: x.ohm, label: `${x.label}, about ${x.ohm} Ω·m` })), { value: 0, label: 'As it was measured' }]}
              />
              {own && <Num label="Its resistivity" unit="Ω·m" dp={0} min={0} value={rest.soil} placeholder={plain(soil, 0)} onChange={(x) => typeIn({ soil: x })} />}
              <Num label="Length in the ground" unit="m" dp={2} min={0} value={rest.rod} placeholder={plain(long, 2)} hint="Two 1.2 m rods make 2.4" onChange={(rod) => typeIn({ rod })} />
              <Select label="Rod" value={thick} onChange={(x) => typeIn({ thick: x })} options={RODS} />
              <Num label="How many, in a line" dp={0} min={1} value={rest.rods} placeholder="1" hint={(rest.rods ?? 1) > MOST_RODS ? `Worked out for up to ${MOST_RODS}` : undefined} onChange={(x) => typeIn({ rods: x })} />
              {rods > 1 && <Num label="Between them" unit="m" dp={2} min={0} value={rest.apart} placeholder={plain(apart, 2)} hint="As far as they are deep, or more" onChange={(x) => typeIn({ apart: x })} />}
              {rods === 1 && rcd}
            </div>
          )}
          {(test || rods > 1) && rcd}
          {test && <Small>Put the current spike 30 to 50 m away and the test spike half way to it, and take a reading. Then move the test spike about a tenth of that distance nearer for the second, and as far the other way for the third.</Small>}
        </>
      }
      answer={
        ohms === undefined ? (
          <Answer figs={[{ label: 'Earth electrode', n: '—' }]}>Type in the three readings.</Answer>
        ) : (
          <Answer
            figs={[
              { label: test ? 'The electrode is' : 'It should be about', n: ohmText(ohms), unit: 'Ω' },
              { label: `Most for ${idn} mA`, n: most, unit: 'Ω' },
            ]}
            status={ohms > most ? 'fail' : ohms > 200 || (test && !read!.good) ? 'warn' : 'pass'}
            chip={ohms > most ? 'Too high' : test && !read!.good ? 'Test again' : ohms > 200 ? 'May not stay steady' : undefined}
          >
            {test && !read!.good
              ? `One reading is ${plain(read!.off * 100, 0)} % away from the middle of them, and it should be within 5 %. Move the current spike further off and test again.`
              : ohms > 200
                ? 'Over 200 Ω it may change as the ground dries out. A longer rod, or another one, brings it down.'
                : test
                  ? 'All three are within 5 % of their average.'
                  : 'Under 200 Ω, which stays steady enough. Test it once it is in: the ground may be very different.'}
          </Answer>
        )
      }
    >
      <Steps>
        {test && read?.good && rodded && !looking && had !== down && <Step on icon={<ClipboardPen size={18} />} label="Write it down on this build" say={`The electrode’s resistance under Supply${had === undefined ? '' : `, instead of ${had} Ω`}`} onClick={write} />}
        {ohms !== undefined && (
          <Step
            icon={<Cable size={18} />}
            label={`Size a cable with it as Ze, ${ohmText(ohms)} Ω`}
            say="On a TT supply, behind an RCD"
            onClick={() => (typeIn({ ze: ra, earthing: 'TT' }), openCalc('cable'))}
          />
        )}
      </Steps>
      {!test && ohms !== undefined && (
        <Sums
          rows={[
            [`One rod: ${soil} ÷ (2π × ${plain(long, 2)}) × (ln(8 × ${plain(long, 2)} ÷ ${plain(thick / 1000, 4)}) − 1)`, `${ohmText(rodOhms(soil, long, thick))} Ω`],
            rods > 1 && [`${rods} of them, ${plain(apart, 2)} m apart`, `${ohmText(ohms)} Ω`],
          ]}
        />
      )}
      <Small>
        {test ? 'Fall-of-potential test: Guidance Note 3. ' : 'Rod formula and usual ground from BS 7430. Real ground may be a third of that or three times it. '}
        On a TT supply 411.5.3 holds RA × IΔn to 50 V, and its note says that over 200 Ω may not be steady.
      </Small>
    </Calc>
  )
}

// ───────────────────────── Conduit and trunking ─────────────────────────

export function Fill() {
  const { rest } = useFigures()
  const p = useStore((s) => s.project)
  const [picking, setPicking] = useState(false)
  const trunk = !!rest.trunk
  const wires = rest.wires ?? []
  const metres = rest.between ?? 3
  const bends = Math.round(rest.bends ?? 0)
  const list = trunk ? inTrunking(wires, !!rest.hot) : inConduit(wires, metres, bends)
  const best = list.find((x) => x.used <= x.room)
  const put = (to: Core1[]) => typeIn({ wires: to.length ? to : undefined })
  const change = (i: number, x: Partial<Core1>) => put(wires.map((w, j) => (j === i ? { ...w, ...x } : w)))
  const singles = p?.circuits.filter((c) => coresOf(c).length) ?? []
  const n = wires.reduce((t, x) => t + x.n, 0)
  const far = !trunk && conduitTooLong(metres, bends)
  return (
    <Calc
      boxes={
        <>
          <Seg
            value={trunk ? 'trunk' : 'pipe'}
            onChange={(x) => typeIn({ trunk: x === 'trunk' || undefined })}
            options={[
              { value: 'pipe', label: 'Conduit' },
              { value: 'trunk', label: 'Trunking' },
            ]}
          />
          {!!singles.length && (
            <button className="btn calc-take" onClick={() => setPicking(true)}>
              <Plus size={16} /> Add the singles of a circuit on this build
            </button>
          )}
          {picking && p && (
            <PickCircuit
              p={p}
              title="Which circuit’s singles?"
              circuits={singles}
              say={(c) => coresOf(c).map((x) => `${x.n} × ${CORE[x.core].label}`).join(', ')}
              onClose={() => setPicking(false)}
              onPick={(c) => {
                const back = takeBack()
                put(together([...wires, ...coresOf(c)]))
                useStore.getState().toastWith(`Added the singles of ${nameOf(p, c)}`, { label: 'Undo', run: back })
              }}
            />
          )}
          <div className="calc-add">
            {['1.5', '2.5', '4', '6', '10'].map((core) => (
              <button key={core} className="btn sm" onClick={() => put(together([...wires, { core, n: 3 }]))}>
                <Plus size={14} /> 3 × {core} mm²
              </button>
            ))}
          </div>
          {wires.map((x, i) => (
            <div key={i} className="calc-line row">
              <div className="grow">
                <Select label="Single" value={x.core} onChange={(core) => change(i, { core })} options={CORES.map((c) => ({ value: c.id, label: c.label }))} />
              </div>
              <div className="calc-count">
                <Num label="How many" dp={0} min={1} required value={x.n} onChange={(v) => change(i, { n: Math.round(v ?? 1) })} />
              </div>
              <button className="icon-btn" onClick={() => put(wires.filter((_, j) => j !== i))} aria-label={`Take the ${CORE[x.core].label} off`} title="Take it off">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {trunk ? (
            <Toggle label="90 °C insulation (LSZH)" checked={!!rest.hot} onChange={(hot) => typeIn({ hot: hot || undefined })} />
          ) : (
            <div className="grid c2">
              <Num label="Between two boxes" unit="m" dp={1} min={0} value={rest.between} placeholder={plain(metres)} onChange={(between) => typeIn({ between })} />
              <Num label="Bends in it" dp={0} min={0} value={rest.bends} placeholder="none" onChange={(x) => typeIn({ bends: x })} />
            </div>
          )}
        </>
      }
      answer={
        <Answer figs={[{ label: trunk ? 'Smallest trunking' : 'Smallest conduit', n: !n ? '—' : best ? best.label.replace(' mm', '') : 'None', unit: n && best ? 'mm' : undefined }]} status={n && far ? 'warn' : undefined} chip={far ? 'Put a box in it' : undefined}>
          {!n
            ? 'Put in the cables that go in it.'
            : far
              ? 'The tables stop at 10 m between boxes, and sooner with three bends or more: this is a guess. A box on the way makes it easier to draw in.'
              : best
                ? `${n} single${n === 1 ? '' : 's'} take up ${plain((best.used / best.room) * 100, 0)} % of what the tables let go in it.`
                : 'They need more than one.'}
        </Answer>
      }
    >
      {n > 0 && (
        <div className="work">
          <b>In each size</b>
          <div className="calc-bars">
            {list
              .filter((x) => x.used <= x.room * 3)
              .slice(0, 9)
              .map((x) => (
                <div key={x.label} className={x === best ? 'on' : ''}>
                  <span>{x.label}</span>
                  <div className={`bar ${x.used > x.room ? 'bad' : ''}`}>
                    <i style={{ width: `${Math.min(100, (x.used / x.room) * 100)}%` }} />
                  </div>
                  <span className="mono">{plain((x.used / x.room) * 100, 0)} %</span>
                </div>
              ))}
          </div>
        </div>
      )}
      <Small>
        On-Site Guide, Appendix E: each cable has a term and each {trunk ? 'trunking' : 'conduit'} a factor that the terms may not add up to more than. {trunk ? 'It comes to 45 % of the space inside. There is no term for 1 mm² in trunking, so it is counted as 1.5.' : 'More room is needed the longer the run and the more bends there are in it.'} Cables that share it carry less: put them under Circuits together when you size them.
      </Small>
    </Calc>
  )
}

// ───────────────────────── LED drivers ─────────────────────────

export function Led() {
  const { rest, kind, run } = useFigures()
  const starts = !!rest.starts
  // a driver
  const each = rest.ledW ?? 14.4
  const n = rest.ledN ?? 5
  const share = rest.ledShare || 80
  const load = each * n
  const wants = load / (share / 100)
  // a breaker: the one the lights are on, where a lighting circuit is being worked on
  const lights = kind === 'lighting' ? run : {}
  const curve = rest.ledCurve ?? (curveFor('MCB', lights.curve ?? 'B') as Curve)
  const rating = rest.ledRating ?? (lights.rating || 6)
  const b16 = rest.b16
  const byStart = b16 === undefined ? undefined : startsOn(b16, curve, rating)
  const byLoad = rest.ledA ? Math.floor(rating / rest.ledA + 1e-9) : undefined
  const most = byStart === undefined ? byLoad : byLoad === undefined ? byStart : Math.min(byStart, byLoad)
  const amps = most !== undefined && rest.ledA ? most * rest.ledA : undefined
  return (
    <Calc
      boxes={
        <>
          <Seg
            value={starts ? 'breaker' : 'driver'}
            onChange={(x) => typeIn({ starts: x === 'breaker' || undefined })}
            options={[
              { value: 'driver', label: 'On a driver' },
              { value: 'breaker', label: 'On a breaker' },
            ]}
          />
          {starts ? (
            <div className="grid c2">
              <Num label="Most on a B16, off the maker’s sheet" dp={0} min={0} value={b16} placeholder="look it up" className="span2" hint="How many of these drivers or fittings may come on together on a 16 A type B" onChange={(x) => typeIn({ b16: x })} />
              <Select label="Breaker" value={curve} onChange={(x) => typeIn({ ledCurve: x })} options={['B', 'C', 'D']} />
              <Select label="Rating" value={rating} onChange={(x) => typeIn({ ledRating: x })} options={[6, 10, 16, 20].map((q) => ({ value: q, label: `${q} A` }))} />
              <Num label="Each one draws" unit="A" dp={3} min={0} value={rest.ledA} placeholder="if you know it" className="span2" hint="Off its label: more than its watts say, where its power factor is low" onChange={(x) => typeIn({ ledA: x })} />
            </div>
          ) : (
            <div className="grid c2">
              <Num label="Each fitting, or a metre of tape" unit="W" dp={1} min={0} value={rest.ledW} placeholder={plain(each)} onChange={(x) => typeIn({ ledW: x })} />
              <Num label="How many, or metres" dp={1} min={0} value={rest.ledN} placeholder={plain(n)} onChange={(x) => typeIn({ ledN: x })} />
              <Num label="Load it to no more than" unit="%" dp={0} min={1} value={rest.ledShare} placeholder={plain(share, 0)} className="span2" hint="Of what it is rated at. The maker’s sheet may say more" onChange={(x) => typeIn({ ledShare: x })} />
            </div>
          )}
        </>
      }
      answer={
        starts ? (
          <Answer figs={[{ label: `Most on a ${curve}${rating}`, n: most ?? '—' }, ...(amps === undefined ? [] : [{ label: 'They draw', n: plain(amps), unit: 'A' }])]}>
            {most === undefined ? 'Type in what the maker lets go on a B16.' : byLoad !== undefined && byStart !== undefined && byLoad < byStart ? 'It is the load that stops it there.' : byStart !== undefined ? 'It is the rush of current as they come on that stops it there, not the load.' : 'By their load alone: the rush as they come on may allow far fewer.'}
          </Answer>
        ) : (
          <Answer
            figs={[
              { label: 'A driver of at least', n: plain(wants, 0), unit: 'W' },
              { label: 'For a load of', n: plain(load), unit: 'W' },
            ]}
          >
            {plain(load)} W is {plain(share, 0)} % of it. Its volts, or its milliamps, have to be the ones the fittings are made for.
          </Answer>
        )
      }
    >
      <Steps>
        {starts && amps !== undefined && (
          <Step
            icon={<Cable size={18} />}
            label={`Size a lighting cable for ${plain(amps)} A`}
            say={`On a ${curve}${rating}`}
            onClick={() => (setKind('lighting'), typeIn({ amps: Number(amps.toFixed(1)), curve, rating, csa: 0 }, 'lighting'), openCalc('cable'))}
          />
        )}
        {!starts && <Step icon={<Plus size={18} />} label="How many drivers go on a breaker?" onClick={() => typeIn({ starts: true })} />}
      </Steps>
      {starts ? (
        b16 !== undefined && (
          <Sums
            title="From a B16 to other breakers"
            rows={(['B', 'C'] as const).flatMap((cv) => [6, 10, 16].map((q) => [`${cv}${q}: ${q} × ${TRIPS[cv][0]} ÷ (16 × ${TRIPS.B[0]}) of what goes on a B16`, String(startsOn(b16, cv, q))] as const))}
          />
        )
      ) : (
        <Sums
          rows={[
            [`${plain(each)} W × ${plain(n)}`, `${plain(load)} W`],
            [`÷ ${plain(share / 100, 2)}`, `${plain(wants)} W`],
          ]}
        />
      )}
      <Small>
        {starts
          ? 'Drivers take a very large current for a moment as they come on, and a breaker sees them all at once. How many it lets by goes with the current it is sure to hold: 3 times its rating for a type B, 5 for a type C and 10 for a type D (BS EN 60898). Where the maker gives a figure for your breaker, go by that.'
          : 'Loading a driver to 80 % or less is common practice, not a rule: it runs cooler and lasts longer.'}
      </Small>
    </Calc>
  )
}

// ───────────────────────── Emergency-light battery ─────────────────────────

export function Battery() {
  const { rest } = useFigures()
  const lasts = !!rest.lasts
  const watts = rest.emW ?? 3
  const volts = rest.emV || 3.6
  const hours = rest.emH || 3
  const eff = rest.emEff || 0.85
  const spare = rest.emSpare ?? 25
  const ah = rest.emAh ?? 4
  const wants = batteryAh(watts, volts, hours, eff, spare / 100)
  const goes = watts > 0 ? batteryHours(ah, watts, volts, eff, spare / 100) : 0
  const amps = watts / (volts * eff)
  return (
    <Calc
      boxes={
        <>
          <Seg
            value={lasts ? 'lasts' : 'size'}
            onChange={(x) => typeIn({ lasts: x === 'lasts' || undefined })}
            options={[
              { value: 'size', label: 'Which battery' },
              { value: 'lasts', label: 'How long it lasts' },
            ]}
          />
          <div className="grid c2">
            <Num label="Load in an emergency" unit="W" dp={1} min={0} value={rest.emW} placeholder={plain(watts)} hint="All the lamps on this battery" onChange={(emW) => typeIn({ emW })} />
            <Num label="Battery" unit="V" dp={1} min={0} value={rest.emV} placeholder={plain(volts)} onChange={(emV) => typeIn({ emV })} />
            {lasts ? <Num label="Battery" unit="Ah" dp={1} min={0} value={rest.emAh} placeholder={plain(ah)} onChange={(emAh) => typeIn({ emAh })} /> : <Num label="It has to last" unit="h" dp={1} min={0} value={rest.emH} placeholder={plain(hours)} onChange={(emH) => typeIn({ emH })} />}
            <Num label="Allow for its age" unit="%" dp={0} min={0} value={rest.emSpare} placeholder={plain(spare, 0)} onChange={(emSpare) => typeIn({ emSpare })} />
            <Num label="Efficiency of the electronics" dp={2} min={0} value={rest.emEff} placeholder={plain(eff, 2)} className="span2" hint="0.85 is 85 %" onChange={(x) => typeIn({ emEff: x === undefined ? undefined : x > 1 ? x / 100 : x })} />
          </div>
          <Small>Grey figures are only a guess at a usual fitting. Its label has the right ones.</Small>
        </>
      }
      answer={
        lasts ? (
          <Answer figs={[{ label: 'It should last', n: plain(goes), unit: 'h' }]} status={goes >= 3 - 1e-6 ? 'pass' : 'warn'} chip={goes >= 3 - 1e-6 ? undefined : 'Under 3 hours'}>
            {plain(ah)} Ah at {plain(volts)} V, once it has lost some of what it held when new.
          </Answer>
        ) : (
          <Answer figs={[{ label: 'A battery of at least', n: plain(wants), unit: 'Ah' }]}>
            At {plain(volts)} V, to keep {plain(watts)} W going for {plain(hours)} hour{hours === 1 ? '' : 's'}.
          </Answer>
        )
      }
    >
      <Sums
        rows={[
          [`It gives ${plain(watts)} W ÷ (${plain(volts)} V × ${plain(eff, 2)})`, `${plain(amps, 2)} A`],
          lasts ? [`${plain(ah)} Ah ÷ ${plain(1 + spare / 100, 2)} ÷ ${plain(amps, 2)} A`, `${plain(goes, 2)} h`] : [`× ${plain(hours)} h × ${plain(1 + spare / 100, 2)} for its age`, `${plain(wants, 2)} Ah`],
        ]}
      />
      <Small>
        Three hours is usual in most places (BS 5266-1). A quarter more is a usual allowance for a battery that is getting old. Batteries give less in the cold, and less still where they are run down in an hour or two: the maker’s sheet has the figures.
      </Small>
    </Calc>
  )
}
