// The cutaways of bigger work: fire alarms, emergency lights, sites, containment, cars, solar and heat pumps. Each has its name and the names of
// its parts in src/model/shows.ts, as the rest of them have.

import { type ReactNode, useContext } from 'react'
import type { Cutaway as Kind } from '../model/shows'
import { Mark, Wire, each } from './draw'
import { Dim, Lit, METAL, Part } from './part'

/** A small light. It is on where it always is, or where the slide is about the part that puts it on. */
function Lamp({ x, y, ink, on, by, r = 4.6 }: { x: number; y: number; ink: string; on?: boolean; by?: string; r?: number }) {
  const lit = useContext(Lit)
  const glows = on || (!!by && !!lit?.includes(by))
  return (
    <>
      {glows && <circle cx={x} cy={y} r={r * 2.1} fill={ink} opacity={0.32} />}
      <circle cx={x} cy={y} r={r} fill={ink} opacity={glows ? 1 : 0.28} stroke="var(--edge)" />
    </>
  )
}
const [GREEN, AMBER, RED] = ['#2fbf63', '#f0b429', '#e5383b']
const SMALL = { fontSize: 9.5 } as const

/** An emergency light of its own, and how it is made to come on. With its lamp or the test switch in question the mains is off, so it is lit from its battery and nothing is charging. */
function EmergencyLight() {
  const lit = useContext(Lit)
  const off = !!lit?.some((x) => x === 'Lamp' || x === 'Test switch')
  return (
    <>
      <rect x={10} y={66} width={56} height={62} rx={6} className="sh-body" strokeWidth={1.6} />
      <rect x={28} y={78} width={20} height={36} rx={3} className="sh-back" />
      <rect x={31} y={81} width={14} height={14} rx={2} fill="var(--dim)" />
      <Wire d="M 66 84 H 108" tone="brown" />
      <rect x={96} y={58} width={58} height={56} rx={5} className="sh-back" strokeWidth={1.6} />
      <circle cx={125} cy={84} r={14} fill={METAL} stroke="var(--edge)" />
      <g transform={`rotate(${off ? 90 : 0} 125 84)`}>
        <path d="M 125 76 V 92" stroke="#15181c" strokeWidth={4} strokeLinecap="round" />
      </g>
      <rect x={178} y={34} width={170} height={122} rx={10} className="sh-body" strokeWidth={1.6} />
      <Wire d="M 152 84 H 282 C 294 84, 298 88, 298 99" tone="brown" dim={off} />
      <Wire d="M 66 112 H 80 C 92 112, 84 144, 104 144 H 268 C 282 144, 276 128, 289 128" tone="blue" />
      {off && <rect x={186} y={40} width={154} height={32} rx={14} fill="#ffe28a" opacity={0.5} />}
      <rect x={194} y={46} width={138} height={20} rx={10} fill={off ? '#fff3c4' : 'var(--back)'} stroke="var(--edge)" strokeWidth={1.4} />
      {each(3, (i) => (
        <g transform={`translate(${190 + i * 25} 98)`}>
          <rect width={22} height={36} rx={4} fill="#3d7dd8" stroke="var(--edge)" />
          <rect x={7} y={-4} width={8} height={4} fill={METAL} stroke="var(--edge)" strokeWidth={0.8} />
        </g>
      ))}
      <Wire d="M 262 110 H 290" tone="red" thick={3} />
      <rect x={288} y={98} width={46} height={42} rx={4} className="sh-back" strokeWidth={1.4} />
      <path d="M 320 98 V 68" className="sh-line" strokeWidth={2} />
      <Lamp x={311} y={119} ink={GREEN} on={!off} r={5.5} />
      <Part name="Lights circuit" x={38} y={42} to={[38, 66]} wide={60} />
      <Part name="Test switch" x={124} y={34} to={[125, 70]} wide={70} />
      <Part name="Lamp" x={263} y={16} to={[263, 47]} />
      <Part name="Battery" x={226} y={178} to={[226, 134]} />
      <Part name="Charging light" x={312} y={180} to={[311, 125]} wide={90} />
    </>
  )
}

const YELLOW = '#f2c62e'
/** The front of a site socket. The slot is always at the bottom. Where the earth is, and how many pins there are, keep one voltage out of another: `earth` is its place on a clock. */
function SiteSocket({ x, ink, pins, earth }: { x: number; ink: string; pins: number; earth: number }) {
  const lit = useContext(Lit)?.includes('Earth pin')
  const at = (i: number) => {
    const a = ((earth / 12 + i / pins) * 2 - 0.5) * Math.PI
    return [x + Math.cos(a) * 21, 84 + Math.sin(a) * 21] as const
  }
  return (
    <>
      <circle cx={x} cy={84} r={48} fill={ink} stroke="var(--edge)" strokeWidth={1.6} />
      <circle cx={x} cy={84} r={36} fill="#e9edf2" stroke="rgba(0,0,0,.4)" />
      <rect x={x - 5} y={114} width={10} height={9} rx={2} fill={ink} stroke="rgba(0,0,0,.4)" />
      {each(pins, (i) => (
        <circle cx={at(i)[0]} cy={at(i)[1]} r={i ? 4.6 : 6.6} fill={i ? '#2b3038' : 'var(--w-green)'} stroke="rgba(0,0,0,.5)" />
      ))}
      {lit && <circle cx={at(0)[0]} cy={at(0)[1]} r={11} fill="none" stroke="var(--lit)" strokeWidth={2.6} />}
    </>
  )
}
/** The winding of a transformer, from the top down: `way` is the side that it bulges to. */
const winding = (x: number, way: 1 | -1) => `M ${x} 60 ${Array.from({ length: 5 }, () => `q ${way * 17} 8 0 16`).join(' ')}`

const STEEL = '#c9d0d9'
const COPPER = '#c88a4a'
/** The end of a wire: its insulation, and the copper in it. */
const End = ({ x, y, r, ink }: { x: number; y: number; r: number; ink: string }) => (
  <>
    <circle cx={x} cy={y} r={r} fill={ink} stroke="var(--edge)" strokeWidth={0.8} />
    <circle cx={x} cy={y} r={r * 0.5} fill={COPPER} />
  </>
)
const PHASES = ['var(--w-brown)', 'var(--w-blue)', 'var(--w-green)', 'var(--w-black)', 'var(--w-grey)']
/** Wires through a steel plate, in as many holes as there are places for them. Steel round one wire by itself gets hot. */
const Plate = ({ x, holes, r }: { x: number; holes: number[]; r: number }) => (
  <>
    <rect x={x} y={34} width={150} height={106} rx={6} fill={STEEL} stroke="var(--edge)" strokeWidth={1.4} />
    {holes.map((h) => (
      <g key={h}>
        {holes.length > 1 && <circle cx={x + h} cy={87} r={r + 9} fill="#e5383b" opacity={0.35} />}
        <circle cx={x + h} cy={87} r={r} fill="#3b424d" stroke="rgba(0,0,0,.5)" />
      </g>
    ))}
  </>
)

const DATA = '#8f7ae0'
/** A length of cable, for power or for data, as wide as it is. */
const Run = ({ d, data }: { d: string; data?: boolean }) => (
  <>
    <path d={d} fill="none" stroke="var(--edge)" strokeWidth={data ? 12.6 : 19} />
    <path d={d} fill="none" stroke={data ? DATA : '#dfe4ea'} strokeWidth={data ? 11 : 17} />
    <path d={d} fill="none" stroke="rgba(0,0,0,.14)" strokeWidth={1.4} />
  </>
)
const PAIRS = ['#ef7d1a', '#2f9e4f', '#2f72d6', '#8a5327']

/** What a house takes and what is left of its main fuse for the car, at three times of a day: amps of each. */
const DAY = [
  { at: 'Shower on', house: 45, car: 15 },
  { at: 'Evening', house: 24, car: 32 },
  { at: 'Night', house: 5, car: 32 },
]

/** A switch that is turned by hand, on or off. */
const Turn = ({ x, y, off }: { x: number; y: number; off?: boolean }) => (
  <>
    <rect x={x - 19} y={y - 20} width={38} height={40} rx={4} fill={YELLOW} stroke="rgba(0,0,0,.45)" />
    <circle cx={x} cy={y} r={13} fill="#d8302f" stroke="rgba(0,0,0,.45)" />
    <rect x={x - 3.5} y={y - 14} width={7} height={28} rx={2} fill="#8f1717" transform={`rotate(${off ? 90 : 0} ${x} ${y})`} />
  </>
)
/** What is live, as a glow round the wire. */
const Live = ({ d }: { d: string }) => <path d={d} fill="none" stroke="#e5383b" strokeWidth={13} opacity={0.3} strokeLinejoin="round" />

/** Six panels in a string, down to the board. With either isolator in question both are off, and the wires down from the roof are still live. */
function SolarString() {
  const lit = useContext(Lit)
  const off = !!lit?.some((x) => x.endsWith('isolator'))
  const plus = 'M 52 98 V 116 H 66 V 136'
  const minus = 'M 142 98 V 112 H 82 V 136'
  return (
    <>
      <circle cx={318} cy={34} r={14} fill="#ffc531" />
      <path d={Array.from({ length: 8 }, (_, i) => `M ${318 + Math.cos((i * Math.PI) / 4) * 19} ${34 + Math.sin((i * Math.PI) / 4) * 19} L ${318 + Math.cos((i * Math.PI) / 4) * 26} ${34 + Math.sin((i * Math.PI) / 4) * 26}`).join(' ')} stroke="#ffc531" strokeWidth={3} strokeLinecap="round" />
      <path d="M 8 106 L 38 8 H 196 L 166 106 Z" fill="#a2644c" stroke="var(--edge)" />
      {each(6, (i) => {
        const [row, x] = [Math.floor(i / 3), (i % 3) * 44]
        return (
          <g transform={`translate(${46 + x - row * 12.6} ${14 + row * 42}) skewX(-17)`}>
            <rect width={41} height={38} rx={1.5} fill="#1f3d6b" stroke="#c9d0d9" strokeWidth={1.6} />
            <path d="M 10.2 0 V 38 M 20.5 0 V 38 M 30.8 0 V 38 M 0 12.7 H 41 M 0 25.4 H 41" stroke="#5b7bb0" strokeWidth={0.8} />
          </g>
        )
      })}
      <path d="M 78 82 h 14 M 122 82 h 14 M 158 52 v 8 M 94 34 h 12 M 138 34 h 12" stroke="#ffc531" strokeWidth={3} strokeLinecap="round" />
      <Live d={plus} />
      <Live d={minus} />
      <Wire d={plus} tone="red" />
      <Wire d={minus} tone="black" />
      <Turn x={74} y={154} off={off} />
      <Wire d="M 93 148 H 128" tone="red" dim={off} />
      <Wire d="M 93 160 H 128" tone="black" dim={off} />
      <rect x={128} y={130} width={58} height={48} rx={5} className="sh-body" strokeWidth={1.6} />
      <text x={157} y={151} textAnchor="middle" style={{ fontSize: 11 }}>
        d.c.
      </text>
      <text x={157} y={168} textAnchor="middle" style={{ fontSize: 11 }}>
        to a.c.
      </text>
      <Wire d="M 186 154 H 212" tone="brown" dim={off} />
      <Turn x={231} y={154} off={off} />
      <Wire d="M 250 154 H 282" tone="brown" />
      <rect x={282} y={126} width={66} height={54} rx={5} className="sh-back" strokeWidth={1.6} />
      {each(5, (i) => (
        <rect x={290 + i * 10.5} y={138} width={8} height={30} rx={1.5} className="sh-body" />
      ))}
      <Part name="Panels" x={228} y={26} to={[176, 34]} wide={56} />
      <Part name="D.c. cables" x={20} y={126} to={[50, 112]} wide={40} />
      <Part name="D.c. isolator" x={74} y={192} wide={84} />
      <Part name="Inverter" x={157} y={192} wide={62} />
      <Part name="A.c. isolator" x={234} y={192} wide={84} />
      <Part name="Board" x={315} y={192} wide={50} />
    </>
  )
}

/** A battery beside the mains, and what cuts the street off when the mains fails. With that in question the mains has gone, and the battery feeds the house. */
function HomeBattery() {
  const lit = useContext(Lit)
  const gone = !!lit?.includes('Changeover')
  return (
    <>
      <rect x={0} y={170} width={360} height={30} fill="#8a6a4a" opacity={0.28} />
      <path d="M 0 170 H 360" stroke="#8a6a4a" strokeWidth={2} />
      <path d="M 156 12 H 260" stroke={METAL} strokeWidth={6} />
      <path d="M 192 15 H 224 L 218 26 H 198 Z" fill="#fbfcfd" stroke="var(--edge)" strokeWidth={1.4} />
      <circle cx={208} cy={21} r={2.4} fill={GREEN} />
      <Wire d="M 29 200 V 112" tone="black" thick={7} dim={gone} />
      <rect x={12} y={66} width={34} height={50} rx={4} fill="#3b424d" stroke="rgba(0,0,0,.5)" />
      <rect x={18} y={73} width={22} height={18} rx={2} fill="#5b6470" />
      <Wire d="M 46 92 H 92" tone="brown" dim={gone} />
      <Wire d="M 134 92 H 284 M 208 92 V 116" tone="brown" />
      <Wire d="M 113 118 V 172" tone="green" thick={4} />
      <rect x={109} y={164} width={8} height={36} rx={2} fill={COPPER} stroke="rgba(0,0,0,.45)" />
      <rect x={84} y={64} width={58} height={56} rx={5} className="sh-body" strokeWidth={1.8} />
      <circle cx={98} cy={92} r={4} fill="var(--ink)" />
      <circle cx={128} cy={92} r={4} fill="var(--ink)" />
      <path d={gone ? 'M 128 92 L 104 74' : 'M 128 92 H 98'} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
      <rect x={172} y={114} width={72} height={54} rx={5} className="sh-body" strokeWidth={1.8} />
      {each(4, (i) => (
        <rect x={180 + i * 14.6} y={124} width={11.6} height={30} rx={2} fill={i < 3 ? GREEN : 'var(--back)'} stroke="var(--edge)" />
      ))}
      <rect x={284} y={64} width={66} height={56} rx={5} className="sh-back" strokeWidth={1.6} />
      {each(5, (i) => (
        <rect x={292 + i * 10.5} y={77} width={8} height={30} rx={1.5} className="sh-body" />
      ))}
      <Part name="Mains" x={29} y={52} to={[29, 68]} wide={48} />
      <Part name="Changeover" x={113} y={48} to={[113, 66]} wide={78} />
      <Part name="Board" x={317} y={48} to={[317, 66]} wide={50} />
      <Part name="Battery" x={292} y={146} to={[244, 142]} wide={56} />
      <Part name="Earth rod" x={64} y={150} to={[109, 178]} wide={64} />
      <Part name="Alarm" x={262} y={32} to={[220, 21]} wide={48} />
    </>
  )
}

/** A heat pump outside, its switch on the wall away from it, and what it feeds indoors. The space round it that has to be clear stands out only when it is in question. */
function HeatPump() {
  const clear = useContext(Lit)?.includes('Clear space')
  return (
    <>
      <path d="M 0 172 H 360" stroke="var(--edge)" strokeWidth={2} />
      <rect x={6} y={72} width={132} height={100} rx={9} fill={AMBER} fillOpacity={clear ? 0.26 : 0.08} stroke={AMBER} strokeWidth={clear ? 2.4 : 1.4} strokeDasharray="6 4" />
      <Wire d="M 122 142 H 256" tone="red" thick={6} />
      <Wire d="M 122 154 H 256" tone="blue" thick={6} />
      <rect x={178} y={6} width={13} height={166} fill="#a2644c" stroke="var(--edge)" />
      <path d={Array.from({ length: 10 }, (_, i) => `M 178 ${22 + i * 15} H 191`).join(' ')} stroke="var(--edge)" strokeWidth={0.8} />
      <rect x={24} y={92} width={98} height={70} rx={5} className="sh-body" strokeWidth={1.8} />
      <circle cx={60} cy={127} r={27} className="sh-back" strokeWidth={1.6} />
      {each(3, (i) => (
        <path d="M 60 127 C 50 116, 54 104, 62 103 C 68 108, 66 118, 60 127 Z" fill="var(--dim)" transform={`rotate(${i * 120} 60 127)`} />
      ))}
      <path d="M 97 104 H 115 M 97 111 H 115 M 97 118 H 115" className="sh-line" strokeWidth={1.4} />
      <rect x={30} y={162} width={16} height={9} fill="var(--dim)" />
      <rect x={100} y={162} width={16} height={9} fill="var(--dim)" />
      <Wire d="M 210 48 H 176" tone="black" thick={6} />
      <Wire d="M 158 66 V 104 C 158 122, 140 126, 122 126" tone="black" thick={6} />
      <Turn x={158} y={48} />
      <rect x={208} y={28} width={58} height={42} rx={5} className="sh-back" strokeWidth={1.6} />
      {each(4, (i) => (
        <rect x={215 + i * 11.4} y={36} width={9} height={26} rx={1.5} className="sh-body" />
      ))}
      <path d="M 256 96 Q 256 84 268 84 H 296 Q 308 84 308 96 V 166 Q 308 171 303 171 H 261 Q 256 171 256 166 Z" className="sh-body" strokeWidth={1.8} />
      <rect x={262} y={126} width={12} height={16} rx={2} className="sh-back" />
      <path d="M 334 72 V 112 H 308" fill="none" stroke={DATA} strokeWidth={2.4} />
      <rect x={320} y={46} width={28} height={26} rx={4} className="sh-body" strokeWidth={1.6} />
      <text x={334} y={63} textAnchor="middle" className="sh-num" style={{ fontSize: 10.5 }}>
        20°
      </text>
      <Part name="Clear space" x={48} y={52} to={[48, 74]} wide={74} />
      <Part name="Isolator" x={138} y={14} to={[152, 30]} wide={56} />
      <Part name="Board" x={237} y={14} to={[237, 30]} wide={50} />
      <Part name="Room sensor" x={318} y={24} to={[334, 48]} wide={82} />
      <Part name="Outdoor unit" x={73} y={190} to={[73, 160]} wide={82} />
      <Part name="Cylinder" x={282} y={190} to={[282, 168]} wide={60} />
    </>
  )
}

/** The zones of a building, from the ground up and then its stairs, each in a colour of its own as on the plan beside a panel. */
const ZONES = ['#7fa8e6', '#f0b850', '#8ccb98', '#c39be0']
const ZONE_AT: [number, number][] = [
  [262, 128],
  [262, 88],
  [262, 48],
  [58, 88],
]

export const BIGGER = {
  'heat-pump': <HeatPump />,
  'home-battery': <HomeBattery />,
  'solar-string': <SolarString />,
  'detector-gaps': (
    <>
      <path d="M 14 188 V 22 H 346 V 188 Z" className="sh-back" />
      <path d="M 14 188 V 20 H 346 V 188" fill="none" stroke={METAL} strokeWidth={7} />
      <path d="M 10 188 H 350" stroke="var(--edge)" strokeWidth={4} />
      <rect x={78} y={24} width={10} height={162} fill="#c7a27a" stroke="var(--edge)" />
      <path d="M 134 24 H 174 L 169 33 H 139 Z" fill="#fbfcfd" stroke="var(--edge)" strokeWidth={1.4} />
      <path d="M 141 33 H 167 L 162 42 H 146 Z" fill="#e4e8ee" stroke="var(--edge)" strokeWidth={1.2} />
      <circle cx={154} cy={37.5} r={2.6} fill="#e5383b" />
      <path d="M 104 100 H 204" stroke="var(--dim)" strokeDasharray="4 4" />
      <Dim a={[90, 52]} b={[140, 52]} text="500 mm" side={16} />
      <Dim a={[154, 46]} b={[154, 100]} text="500 mm" />
      <path d="M 236 186 V 62 M 338 186 V 62 M 236 104 H 338 M 236 146 H 338" stroke="var(--dim)" strokeWidth={3} />
      {[
        [242, 60, 44],
        [290, 66, 42],
        [246, 110, 38],
        [288, 114, 46],
        [240, 152, 50],
        [296, 156, 38],
      ].map(([x, y, w], i) => (
        <rect key={i} x={x} y={y} width={w} height={(y < 100 ? 104 : y < 146 ? 146 : 186) - y - 1} fill="#d2a56c" stroke="rgba(0,0,0,.4)" />
      ))}
      <Dim a={[264, 24]} b={[264, 59]} text="300 mm" />
      <Part name="New wall" x={46} y={80} to={[78, 104]} wide={44} />
      <Part name="Detector" x={196} y={56} to={[170, 36]} wide={60} />
      <Part name="Clear below" x={156} y={122} wide={88} />
      <Part name="Stock" x={208} y={148} to={[240, 134]} wide={44} />
    </>
  ),
  zones: (
    <>
      <path d="M 24 30 L 34 18 H 296 L 306 30 Z" fill={METAL} stroke="var(--edge)" />
      {[2, 1, 0].map((z, i) => (
        <rect key={z} x={86} y={30 + i * 40} width={210} height={40} fill={ZONES[z]} fillOpacity={0.6} stroke="var(--edge)" strokeWidth={2} />
      ))}
      {[2, 1, 0].map((z, i) => (
        <path key={z} d={`M 156 ${30 + i * 40} v 40 M 226 ${30 + i * 40} v 26`} stroke="var(--edge)" strokeWidth={1.2} />
      ))}
      <rect x={34} y={30} width={52} height={120} fill={ZONES[3]} fillOpacity={0.6} stroke="var(--edge)" strokeWidth={2} />
      <path d="M 40 148 V 138 H 50 V 128 H 60 V 118 H 70 V 110 H 80 M 80 108 H 70 V 98 H 60 V 90 M 60 72 H 50 V 62 H 40" fill="none" stroke="var(--edge)" strokeWidth={1.6} />
      <path d="M 8 150 H 352" className="sh-line" strokeWidth={2} />
      {ZONE_AT.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={10} fill="var(--panel)" stroke="var(--edge)" strokeWidth={1.4} />
          <text x={x} y={y + 4.2} textAnchor="middle" style={{ fontSize: 12, fontWeight: 700 }}>
            {i + 1}
          </text>
        </g>
      ))}
      <path d="M 120 106 C 110 96, 118 92, 118 80 C 128 86, 126 90, 130 94 C 134 90, 132 86, 134 84 C 142 94, 140 102, 132 107 Z" fill="#e5383b" />
      <path d="M 124 106 C 119 101, 123 98, 124 93 C 130 97, 132 101, 129 106 Z" fill="#ffc531" />
      <rect x={312} y={86} width={40} height={60} rx={4} className="sh-body" strokeWidth={1.6} />
      {each(4, (i) => (
        <>
          <Lamp x={324} y={95 + i * 14} ink={RED} on={i === 1} r={3.8} />
          <text x={334} y={98.5 + i * 14} style={{ fontSize: 10 }}>
            {i + 1}
          </text>
        </>
      ))}
      <Part name="Stairs" x={58} y={178} to={[60, 140]} wide={60} />
      <Part name="One floor" x={190} y={178} to={[190, 136]} wide={70} />
      <Part name="Panel" x={328} y={176} to={[332, 146]} wide={50} />
      <Part name="Fire" x={172} y={92} to={[140, 96]} wide={34} />
    </>
  ),
  'car-charger': (
    <>
      <rect x={0} y={0} width={360} height={200} fill="#b5654a" opacity={0.22} />
      {each(8, (i) => (
        <path d={`M 0 ${8 + i * 24} H 360 ${[0, 64, 128, 192, 256, 320].map((x) => `M ${x + (i % 2 ? 0 : 32)} ${8 + i * 24} v 24`).join(' ')}`} stroke="#b5654a" strokeWidth={1} opacity={0.35} fill="none" />
      ))}
      <path d="M 88 146 V 34 Q 88 20 102 20 H 218 Q 232 20 232 34 V 146" fill="none" stroke="#3d7dd8" strokeWidth={6} />
      <rect x={92} y={24} width={136} height={126} rx={12} className="sh-body" strokeWidth={1.8} />
      <rect x={104} y={36} width={112} height={54} rx={4} fill="#2f7d4f" stroke="rgba(0,0,0,.45)" />
      {each(4, (i) => (
        <rect x={112 + i * 25} y={44} width={17} height={i % 2 ? 12 : 18} rx={2} fill="#22303a" />
      ))}
      {each(3, (i) => (
        <circle cx={118 + i * 14} cy={78} r={4.4} fill={METAL} stroke="rgba(0,0,0,.4)" />
      ))}
      {(['brown', 'blue', 'green'] as const).map((tone, i) => (
        <Wire key={tone} d={`M 122 142 C 122 130, ${110 + i * 17} 132, ${110 + i * 17} 116`} tone={tone} thick={4} />
      ))}
      <Wire d="M 176 142 C 176 132, 172 128, 172 116 M 178 142 C 180 134, 184 128, 184 116" tone="grey" thick={2.4} />
      {['L', 'N', 'E'].map((n, i) => (
        <g key={n}>
          <rect x={102 + i * 17} y={100} width={15} height={18} rx={2} className="sh-brass" />
          <text x={109.5 + i * 17} y={113} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 9.5 }}>
            {n}
          </text>
        </g>
      ))}
      <rect x={165} y={100} width={26} height={18} rx={2} className="sh-brass" />
      <text x={178} y={113} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 9.5 }}>
        CT
      </text>
      <path d="M 122 200 V 152" stroke="var(--edge)" strokeWidth={15} />
      <path d="M 122 200 V 152" stroke="#e6eaef" strokeWidth={12.5} />
      <path d="M 177 200 V 152" stroke="#5b6470" strokeWidth={6} />
      <rect x={110} y={146} width={24} height={12} rx={3} fill="#2b3038" stroke="var(--edge)" />
      <rect x={169} y={146} width={16} height={12} rx={3} fill="#2b3038" stroke="var(--edge)" />
      <path d="M 210 150 C 210 206, 268 208, 276 150 C 280 118, 268 108, 284 92" fill="none" stroke="var(--edge)" strokeWidth={11} strokeLinecap="round" />
      <path d="M 210 150 C 210 206, 268 208, 276 150 C 280 118, 268 108, 284 92" fill="none" stroke="#23272e" strokeWidth={8.6} strokeLinecap="round" />
      <g transform="translate(284 78)">
        <path d="M -12 16 L -6 -12 A 14 14 0 1 1 22 -8 L 6 20 Z" fill="#2b3038" stroke="var(--edge)" strokeWidth={1.4} />
        <circle cx={8} cy={-16} r={13.5} fill="#e9edf2" stroke="rgba(0,0,0,.5)" />
        {[
          [-5, -4],
          [5, -4],
          [-7, 3.6],
          [0, 3.6],
          [7, 3.6],
          [-3.6, 9.4],
          [3.6, 9.4],
        ].map(([x, y], i) => (
          <circle key={i} cx={8 + x} cy={-18 + y} r={i < 2 ? 1.7 : 2.5} fill="#2b3038" />
        ))}
      </g>
      <Part name="Seal" x={46} y={62} to={[86, 66]} wide={40} />
      <Part name="Terminals" x={44} y={112} to={[102, 109]} wide={62} />
      <Part name="Supply cable" x={62} y={182} to={[117, 178]} wide={52} />
      <Part name="Clamp wires" x={151} y={180} to={[175, 170]} wide={40} />
      <Part name="Lead" x={318} y={150} to={[278, 144]} wide={40} />
      <Part name="Plug" x={322} y={40} to={[304, 56]} wide={40} />
    </>
  ),
  'load-limit': (
    <>
      <path d="M 60 166 H 300" className="sh-line" strokeWidth={1.4} />
      {DAY.map(({ at, house, car }, i) => {
        const [x, up] = [72 + i * 78, (amps: number) => 166 - amps * 1.7]
        return (
          <g key={at}>
            {house + 32 > 60 && <rect x={x} y={up(house + 32)} width={52} height={(house + 32 - 60) * 1.7} fill="none" stroke="#d8302f" strokeWidth={1.8} strokeDasharray="4 3" />}
            <rect x={x} y={up(house)} width={52} height={house * 1.7} fill="#7d8896" />
            <rect x={x} y={up(house + car)} width={52} height={car * 1.7} fill={GREEN} />
            {house > 9 && (
              <text x={x + 26} y={up(house / 2) + 4} textAnchor="middle" className="sh-white" style={{ fontSize: 11 }}>
                {house}
              </text>
            )}
            <text x={x + 26} y={up(house + car / 2) + 4} textAnchor="middle" className="sh-white" style={{ fontSize: 11 }}>
              {car}
            </text>
            <text x={x + 26} y={182} textAnchor="middle" style={{ fontSize: 11 }}>
              {at}
            </text>
          </g>
        )
      })}
      <path d="M 60 64 H 300" stroke="#d8302f" strokeWidth={2.4} />
      <Part name="Too much" x={34} y={24} to={[72, 44]} wide={56} />
      <text x={304} y={80} className="sh-num" style={{ fontSize: 11 }}>
        60 A
      </text>
      <Part name="Main fuse" x={322} y={42} to={[300, 64]} wide={66} />
      <Part name="Car" x={330} y={108} to={[280, 124]} wide={40} />
      <Part name="House" x={32} y={128} to={[72, 128]} wide={46} />
    </>
  ),
  'site-supply': (
    <>
      <rect x={0} y={152} width={360} height={48} fill="#8a6a4a" opacity={0.28} />
      <path d="M 0 152 H 360" stroke="#8a6a4a" strokeWidth={2} />
      <rect x={34} y={140} width={216} height={12} fill={METAL} stroke="var(--edge)" />
      <rect x={34} y={34} width={216} height={106} rx={5} fill={STEEL} stroke="var(--edge)" strokeWidth={1.8} />
      <rect x={42} y={42} width={168} height={90} rx={3} fill="#eef1f5" stroke="rgba(0,0,0,.35)" />
      <path d="M 26 30 H 258 L 250 36 H 34 Z" fill={METAL} stroke="var(--edge)" />
      <Wire d="M 76 200 V 116" tone="black" thick={7} />
      <rect x={52} y={62} width={32} height={54} rx={3} fill="#3b424d" stroke="rgba(0,0,0,.5)" />
      <rect x={58} y={68} width={20} height={18} rx={2} fill="#5b6470" />
      <Wire d="M 68 62 V 52 H 116 V 60 M 134 74 H 148 M 200 74 H 226 V 122" tone="brown" />
      <rect x={98} y={60} width={36} height={46} rx={3} fill={YELLOW} stroke="rgba(0,0,0,.45)" />
      <circle cx={116} cy={83} r={13} fill="#d8302f" stroke="rgba(0,0,0,.45)" />
      <rect x={112.5} y={68} width={7} height={30} rx={2} fill="#a91f1f" />
      {each(3, (i) => (
        <g transform={`translate(${148 + i * 18} 60)`}>
          <rect width={16} height={38} rx={2} fill="#fbfcfd" stroke="rgba(0,0,0,.45)" />
          <rect x={5} y={6} width={6} height={10} fill="#2b3038" />
          <rect x={4.5} y={24} width={7} height={7} rx={1.5} fill="#f0b429" stroke="rgba(0,0,0,.4)" strokeWidth={0.7} />
        </g>
      ))}
      <rect x={96} y={117} width={92} height={7} rx={1.5} fill={COPPER} stroke="rgba(0,0,0,.45)" />
      <Wire d="M 122 120 V 164" tone="green" thick={4} />
      <rect x={118} y={158} width={8} height={42} rx={2} fill={COPPER} stroke="rgba(0,0,0,.45)" />
      <circle cx={54} cy={124} r={4} fill={COPPER} stroke="rgba(0,0,0,.45)" />
      <path d="M 48 118 l 12 12 M 60 118 l -12 12" stroke="#d8302f" strokeWidth={2.6} strokeLinecap="round" />
      {(['#2f72d6', '#d8302f', '#2f72d6'] as const).map((ink, i) => (
        <g key={i}>
          <rect x={214} y={46 + i * 28} width={30} height={24} rx={4} fill={ink} stroke="rgba(0,0,0,.45)" />
          <circle cx={229} cy={58 + i * 28} r={8} fill="#e9edf2" stroke="rgba(0,0,0,.4)" />
        </g>
      ))}
      <path d="M 246 90 h 8 v 10 h -8" fill="none" stroke={METAL} strokeWidth={3} />
      <rect x={248} y={98} width={13} height={12} rx={2} className="sh-brass" />
      <Part name="Supplier’s fuse" x={56} y={16} to={[66, 66]} />
      <Part name="Off switch" x={138} y={16} to={[118, 66]} />
      <Part name="RCDs" x={196} y={16} to={[176, 62]} />
      <Part name="Sockets" x={306} y={50} to={[242, 58]} />
      <Part name="Lock" x={300} y={114} to={[260, 104]} wide={40} />
      <Part name="Rod" x={164} y={184} to={[126, 180]} wide={40} />
      <Part name="Supplier’s earth" x={33} y={176} to={[53, 129]} wide={50} />
    </>
  ),
  'data-power': (
    <>
      {[6, 126, 246].map((x) => (
        <rect key={x} x={x} y={14} width={108} height={130} rx={8} className="sh-back" />
      ))}
      <Run d="M 52 18 V 140" />
      <Run d="M 67 18 V 140" data />
      <Mark x={106} y={22} good={false} r={10} />
      <Run d="M 150 18 V 140" />
      <Run d="M 212 18 V 140" data />
      <Dim a={[160, 78]} b={[206, 78]} text="50 mm" />
      <text x={183} y={93} textAnchor="middle" style={{ fontSize: 10 }}>
        or more
      </text>
      <Mark x={226} y={22} good r={10} />
      <Run d="M 250 78 H 350" />
      <Run d="M 300 18 V 140" data />
      <Mark x={346} y={22} good r={10} />
      <Part name="Side by side" x={60} y={164} wide={104} />
      <Part name="Apart" x={180} y={164} wide={104} />
      <Part name="Straight across" x={300} y={164} wide={110} />
    </>
  ),
  'data-cable': (
    <>
      <rect x={0} y={82} width={122} height={30} rx={8} fill={DATA} stroke="var(--edge)" strokeWidth={1.5} />
      {PAIRS.map((ink, i) => {
        const [y0, y1] = [87 + i * 6.6, 40 + i * 38]
        const wave = (up: number) => `M 120 ${y0} C 150 ${y0}, 150 ${y1}, 176 ${y1} ${Array.from({ length: 5 }, (_, k) => `q 6 ${(k % 2 ? -8 : 8) * up} 12 0`).join(' ')} L 250 ${y1 + 7 * up}`
        return (
          <g key={ink} fill="none" strokeLinecap="round">
            <path d={wave(1)} stroke="var(--edge)" strokeWidth={5.4} />
            <path d={wave(1)} stroke="#f4f6f8" strokeWidth={4} />
            <path d={wave(1)} stroke={ink} strokeWidth={4} strokeDasharray="4 5" strokeLinecap="butt" />
            <path d={wave(-1)} stroke="var(--edge)" strokeWidth={5.4} />
            <path d={wave(-1)} stroke={ink} strokeWidth={4} />
            <path d={`M 124 ${y0} C 150 ${y0}, 150 ${y1}, 176 ${y1}`} stroke="#f4f6f8" strokeWidth={4} strokeDasharray="4 7" strokeLinecap="butt" />
          </g>
        )
      })}
      <rect x={250} y={18} width={52} height={158} rx={6} className="sh-body" strokeWidth={1.6} />
      {PAIRS.map((ink, i) =>
        [-7, 7].map((up) => <rect key={ink + up} x={254} y={40 + i * 38 + up - 4.5} width={20} height={9} rx={2} className="sh-brass" />),
      )}
      <Dim a={[236, 187]} b={[254, 187]} text="13 mm at most" x={262} side={4} />
      <Part name="Sheath" x={50} y={56} to={[50, 84]} />
      <Part name="Twist" x={128} y={22} to={[194, 38]} wide={50} />
      <Part name="Outlet" x={330} y={70} to={[302, 84]} wide={50} />
    </>
  ),
  trunking: (
    <>
      <path d="M 58 0 V 66 M 236 0 V 66" stroke={METAL} strokeWidth={4} strokeDasharray="3 1.6" />
      <path d="M 12 66 H 300 L 326 92 V 194 H 268 V 134 H 12 Z" fill={STEEL} stroke="var(--edge)" strokeWidth={1.6} />
      <path d="M 12 74 H 296 L 318 96 V 194 H 276 V 126 H 12 Z" fill="#5b6470" />
      {(['brown', 'black', 'grey', 'blue'] as const).map((tone, i) => (
        <Wire key={tone} d={`M 40 ${84 + i * 10.5} H ${304 - i * 10 - 14} Q ${312 - i * 9.4} ${84 + i * 10.5} ${312 - i * 9.4} ${100 + i * 8} V 194`} tone={tone} thick={4.6} />
      ))}
      <Wire d="M 176 115.5 H 200 Q 208 115.5 208 124 V 176" tone="blue" thick={4.6} />
      <rect x={200} y={136} width={16} height={42} fill={STEEL} stroke="var(--edge)" strokeWidth={1.2} />
      <rect x={196} y={126} width={24} height={10} rx={2} className="sh-brass" />
      <path d="M 150 66 V 134" stroke="var(--edge)" strokeWidth={1.8} />
      <rect x={132} y={124} width={36} height={9} rx={2} fill={COPPER} stroke="rgba(0,0,0,.45)" />
      <circle cx={138} cy={128.5} r={2.8} fill={STEEL} stroke="rgba(0,0,0,.5)" />
      <circle cx={162} cy={128.5} r={2.8} fill={STEEL} stroke="rgba(0,0,0,.5)" />
      <rect x={12} y={62} width={82} height={76} rx={2} fill={STEEL} stroke="var(--edge)" strokeWidth={1.6} />
      <path d="M 12 70 H 94 M 12 130 H 94" stroke="rgba(0,0,0,.18)" strokeWidth={1.4} />
      <rect x={44} y={138} width={28} height={8} fill={METAL} stroke="var(--edge)" />
      <rect x={222} y={138} width={28} height={8} fill={METAL} stroke="var(--edge)" />
      <Part name="Support" x={102} y={24} to={[60, 34]} at="start" />
      <Part name="Wires" x={182} y={36} to={[182, 82]} />
      <Part name="Lid" x={26} y={170} to={[36, 134]} wide={40} />
      <Part name="Earth link" x={130} y={170} to={[150, 131]} />
      <Part name="Bush" x={208} y={190} to={[202, 134]} wide={40} />
      <Part name="Bend" x={334} y={40} to={[312, 80]} wide={40} />
    </>
  ),
  'trunking-full': (
    <>
      <path d="M 52 44 V 156 H 308 V 44" fill="none" stroke={STEEL} strokeWidth={7} />
      <path d="M 186 42 V 153" stroke={STEEL} strokeWidth={5} />
      <path d="M 42 58 V 38 H 318 V 58" fill="none" stroke={METAL} strokeWidth={5} />
      <rect x={58} y={44} width={124} height={38} fill="var(--lit)" opacity={0.2} />
      {[6, 5, 6, 3].map((n, row) => each(n, (i) => <End x={120 + (i - (n - 1) / 2) * 20.8} y={142 - row * 18.2} r={10} ink={PHASES[(row * 2 + i) % 5]} />))}
      {each(12, (i) => (
        <End x={202 + (i % 6) * 18} y={145 - Math.floor(i / 6) * 16} r={7.6} ink="#8f7ae0" />
      ))}
      <Part name="Room left" x={120} y={63} wide={90} />
      <Part name="Lid" x={330} y={20} to={[300, 38]} wide={40} />
      <Part name="Divider" x={186} y={16} to={[186, 60]} />
      <Part name="Power" x={118} y={182} to={[118, 146]} />
      <Part name="Data" x={250} y={182} to={[250, 148]} />
    </>
  ),
  'same-hole': (
    <>
      <Plate x={18} holes={[75]} r={36} />
      {PHASES.slice(0, 3).map((ink, i) => (
        <End key={ink} x={93 + Math.cos(((i * 2) / 3 - 0.5) * Math.PI) * 16} y={88 + Math.sin(((i * 2) / 3 - 0.5) * Math.PI) * 16} r={12} ink={ink} />
      ))}
      <Mark x={164} y={40} good r={11} />
      <Plate x={192} holes={[28, 75, 122]} r={16} />
      {PHASES.slice(0, 3).map((ink, i) => (
        <End key={ink} x={220 + i * 47} y={87} r={12} ink={ink} />
      ))}
      <Mark x={338} y={40} good={false} r={11} />
      <Part name="All in one hole" x={93} y={166} wide={150} />
      <Part name="A hole for each" x={267} y={166} wide={150} />
    </>
  ),
  'site-transformer': (
    <>
      <rect x={86} y={26} width={170} height={148} rx={12} fill={YELLOW} stroke="var(--edge)" strokeWidth={1.6} />
      <rect x={96} y={36} width={150} height={128} rx={7} className="sh-body" />
      <Wire d="M 6 60 H 130" tone="brown" />
      <Wire d="M 6 140 H 130" tone="blue" />
      <Wire d={winding(130, 1)} tone="brown" thick={3.4} />
      <path d="M 160 48 V 152 M 168 48 V 152" stroke={METAL} strokeWidth={4} />
      <Wire d={winding(198, -1)} tone="brown" thick={3.4} />
      <Wire d="M 198 60 H 354" tone="brown" />
      <Wire d="M 198 140 H 354" tone="blue" />
      <Wire d="M 198 100 H 286" tone="green" />
      <path d="M 288 89 V 111 M 294 93 V 107 M 300 97 V 103" className="sh-line" strokeWidth={2.4} />
      <Dim a={[44, 64]} b={[44, 136]} text="230 V" />
      <Dim a={[272, 64]} b={[272, 97]} text="55 V" />
      <Dim a={[272, 103]} b={[272, 136]} text="55 V" />
      <Dim a={[346, 64]} b={[346, 136]} text="" />
      <text x={341} y={104} textAnchor="end" className="sh-num" style={{ fontSize: 10.5 }}>
        110 V
      </text>
      <Part name="From the socket" x={42} y={30} to={[42, 57]} wide={64} />
      <Part name="To the tool" x={312} y={30} to={[312, 57]} />
      <Part name="Middle to earth" x={232} y={186} to={[232, 103]} wide={110} />
    </>
  ),
  'site-plugs': (
    <>
      <SiteSocket x={62} ink={YELLOW} pins={3} earth={4} />
      <SiteSocket x={180} ink="#2f72d6" pins={3} earth={6} />
      <SiteSocket x={298} ink="#d5282f" pins={5} earth={6} />
      <Part name="Yellow, 110 V" x={62} y={156} wide={110} />
      <Part name="Blue, 230 V" x={180} y={156} wide={110} />
      <Part name="Red, 400 V" x={298} y={156} wide={110} />
      <Part name="Earth pin" x={128} y={188} to={[84, 97]} wide={90} />
    </>
  ),
  'power-tool': (
    <>
      <Wire d="M 74 122 C 128 122, 96 186, 150 186 C 178 186, 180 178, 181 168" tone="black" thick={6} />
      <path d="M 12 104 H 26 M 12 122 H 26 M 12 140 H 26" stroke={METAL} strokeWidth={5} strokeLinecap="round" />
      <path d="M 24 94 H 52 C 62 94, 62 108, 74 112 V 132 C 62 136, 62 150, 52 150 H 24 Z" fill={YELLOW} stroke="var(--edge)" strokeWidth={1.5} />
      <path d="M 34 94 V 150 M 42 94 V 150" stroke="rgba(0,0,0,.35)" />
      <path d="M 172 154 L 192 158 L 188 176 L 173 173 Z" fill="#15181c" stroke="var(--edge)" />
      <path d="M 156 50 H 268 V 94 H 226 C 214 94, 212 102, 208 118 L 198 158 L 168 152 L 178 96 C 164 94, 156 90, 156 82 Z" fill="#3d7dd8" stroke="var(--edge)" strokeWidth={1.6} />
      {each(4, (i) => (
        <path d={`M ${166 + i * 8} 60 V 82`} stroke="rgba(0,0,0,.4)" strokeWidth={3} strokeLinecap="round" />
      ))}
      <path d="M 214 100 C 222 104, 222 116, 212 122 L 206 120 L 210 104 Z" fill="#15181c" stroke="var(--edge)" />
      <path d="M 268 56 H 284 L 300 62 V 82 L 284 88 H 268 Z" fill="#4b5563" stroke="var(--edge)" strokeWidth={1.4} />
      <path d="M 300 72 H 348" stroke={METAL} strokeWidth={5} strokeLinecap="round" strokeDasharray="7 3" />
      <rect x={212} y={60} width={44} height={22} rx={3} fill="#dff3e4" stroke="rgba(0,0,0,.4)" />
      <path d="M 219 71 L 223 75 L 230 66" fill="none" stroke="#16803c" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 235 67 H 250 M 235 75 H 246" stroke="#16803c" strokeWidth={1.8} />
      <Part name="Plug" x={44} y={72} to={[44, 96]} />
      <Part name="Lead" x={92} y={92} to={[104, 144]} />
      <Part name="Cord grip" x={232} y={184} to={[189, 169]} at="start" />
      <Part name="Switch" x={250} y={128} to={[217, 113]} at="start" />
      <Part name="Case" x={184} y={26} to={[184, 54]} />
      <Part name="Label" x={240} y={26} to={[236, 62]} />
    </>
  ),
  'emergency-light': <EmergencyLight />,
  'call-point': (
    <>
      <path d="M 122 44 L 134 8 H 226 L 238 44 Z" fill="#bcd7ea" opacity={0.42} stroke="var(--edge)" strokeWidth={1.4} />
      <path d="M 122 44 H 238" stroke="var(--edge)" strokeWidth={3} strokeLinecap="round" />
      <rect x={118} y={44} width={124} height={120} rx={9} fill="#c8202c" stroke="var(--edge)" strokeWidth={1.6} />
      <rect x={134} y={62} width={92} height={78} rx={4} fill="#f4f6f8" stroke="rgba(0,0,0,.45)" />
      <circle cx={180} cy={101} r={8.5} fill="#15181c" />
      <path d="M 142 101 H 160 M 153 94 L 161 101 L 153 108 M 218 101 H 200 M 207 94 L 199 101 L 207 108" stroke="#15181c" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 134 131 H 226 V 136 A 4 4 0 0 1 222 140 H 138 A 4 4 0 0 1 134 136 Z" fill="#f2d62e" />
      <Lamp x={180} y={53} ink="#ff8b8b" by="Light" r={3.6} />
      <rect x={171} y={150} width={18} height={6} rx={2} fill="#15181c" />
      <path d="M 175 153 H 185 V 178 H 175 Z" fill="#2b3038" stroke="var(--edge)" />
      <path d="M 160 176 H 200 A 5 5 0 0 1 205 181 V 191 A 5 5 0 0 1 200 196 H 160 A 5 5 0 0 1 155 191 V 181 A 5 5 0 0 1 160 176 Z" fill="#2b3038" stroke="var(--edge)" />
      <Part name="Cover" x={272} y={24} to={[224, 26]} at="start" />
      <Part name="Light" x={88} y={36} to={[175, 53]} at="end" />
      <Part name="Window" x={88} y={101} to={[136, 101]} at="end" />
      <Part name="Band" x={272} y={122} to={[222, 135]} at="start" />
      <Part name="Test key" x={272} y={182} to={[204, 186]} at="start" />
    </>
  ),
  'fire-panel': (
    <>
      <rect x={76} y={22} width={176} height={156} rx={8} className="sh-body" strokeWidth={1.6} />
      <rect x={86} y={32} width={156} height={100} rx={5} className="sh-back" />
      {[['Fire', RED, 'Zone lights'], ['Mains on', GREEN, ''], ['Fault', AMBER, ''], ['Switched off', AMBER, '']].map(([name, ink, by], i) => (
        <g key={name}>
          <Lamp x={98} y={46 + i * 23} ink={ink} on={i === 1} by={by} />
          <text x={108} y={49.5 + i * 23} style={SMALL}>
            {name}
          </text>
        </g>
      ))}
      <path d="M 172 38 V 126" className="sh-faint" />
      {each(4, (i) => (
        <>
          <Lamp x={184} y={46 + i * 23} ink={RED} by={i === 0 ? 'Zone lights' : undefined} />
          <text x={194} y={49.5 + i * 23} style={SMALL}>
            {`Zone ${i + 1}`}
          </text>
        </>
      ))}
      <rect x={90} y={144} width={56} height={22} rx={5} fill="var(--dim)" />
      <rect x={152} y={144} width={50} height={22} rx={5} fill="var(--dim)" />
      <text x={118} y={158.5} textAnchor="middle" style={{ ...SMALL, fill: 'var(--back)', fontWeight: 700 }}>
        Silence
      </text>
      <text x={177} y={158.5} textAnchor="middle" style={{ ...SMALL, fill: 'var(--back)', fontWeight: 700 }}>
        Reset
      </text>
      <circle cx={226} cy={155} r={10} fill={METAL} stroke="var(--edge)" />
      <path d="M 226 149 V 161" stroke="#15181c" strokeWidth={3} strokeLinecap="round" />
      <rect x={278} y={52} width={66} height={84} rx={3} fill="#f4f6f8" stroke="var(--edge)" strokeWidth={1.4} />
      {['#f3b6b0', '#f5dfa0', '#b9dcc0', '#b8d3ee'].map((ink, i) => (
        <rect key={ink} x={284} y={58 + i * 18.4} width={54} height={16.4} fill={ink} stroke="rgba(0,0,0,.35)" strokeWidth={0.8} />
      ))}
      <Part name="Mains light" x={64} y={64} to={[93, 69]} at="end" wide={44} />
      <Part name="Fault light" x={64} y={100} to={[93, 92]} at="end" wide={44} />
      <Part name="Zone lights" x={212} y={10} to={[185, 40]} wide={90} />
      <Part name="Silence" x={64} y={155} to={[92, 155]} at="end" wide={56} />
      <Part name="Reset" x={176} y={190} to={[177, 164]} />
      <Part name="Key" x={262} y={186} to={[232, 160]} wide={40} />
      <Part name="Zone plan" x={311} y={156} to={[311, 134]} wide={80} />
    </>
  ),
} satisfies Partial<Record<Kind, ReactNode>>
