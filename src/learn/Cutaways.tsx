// One thing cut open, or laid out to scale, with its parts named. The ones that a slide is about are lit, and the rest stand back.

import { createContext, useContext, type ReactNode } from 'react'
import { type Cutaway as Kind, CUTAWAYS, type Show } from '../model/shows'
import { Call, LeadTo, Wire, each } from './draw'

const Lit = createContext<readonly string[] | undefined>(undefined)
/** The name of a part, with a line to it. */
function Part({ name, x, y, to, at = 'middle', wide = 84 }: { name: string; x: number; y: number; to?: [number, number]; at?: 'start' | 'middle' | 'end'; wide?: number }) {
  const lit = useContext(Lit)
  const on = !!lit?.includes(name)
  return (
    <g opacity={lit && !on ? 0.45 : 1}>
      <Call x={x} y={y} to={to} at={at} wide={wide} on={on}>
        {name}
      </Call>
    </g>
  )
}
/** How far it is from here to there, with a word on it: over the middle of it, or starting at `x`. */
function Dim({ a, b, text, side = 0, x }: { a: [number, number]; b: [number, number]; text: string; side?: number; x?: number }) {
  const [mx, my] = [x ?? (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const up = a[0] === b[0]
  return (
    <g>
      <path d={`M ${a[0]} ${a[1]} L ${b[0]} ${b[1]} ${up ? `M ${a[0] - 4} ${a[1]} h 8 M ${b[0] - 4} ${b[1]} h 8` : `M ${a[0]} ${a[1] - 4} v 8 M ${b[0]} ${b[1] - 4} v 8`}`} className="sh-line" strokeWidth={1.2} />
      <text x={up ? mx + (side || 6) : mx} y={up ? my + 4 : my + (side || -6)} textAnchor={up ? (side < 0 ? 'end' : 'start') : x === undefined ? 'middle' : 'start'} className="sh-num" style={{ fontSize: 10.5 }}>
        {text}
      </text>
    </g>
  )
}
const METAL = '#aeb7c2'

const DRAWN: Record<Kind, ReactNode> = {
  probe: (
    <>
      <path d="M 232 100 C 290 100, 256 150, 312 150" className="sh-case" strokeWidth={9} />
      <path d="M 232 100 C 290 100, 256 150, 312 150" className="sh-wire" stroke="var(--w-red)" strokeWidth={7} />
      <rect x={28} y={97} width={20} height={6} rx={3} fill={METAL} stroke="var(--edge)" />
      <path d="M 44 94 H 84 V 106 H 44 Z" fill="var(--w-red)" stroke="var(--edge)" />
      <rect x={82} y={78} width={9} height={44} rx={4} fill="var(--w-red)" stroke="var(--edge)" />
      <rect x={90} y={86} width={144} height={28} rx={10} fill="var(--w-red)" stroke="var(--edge)" />
      <rect x={122} y={92} width={66} height={16} rx={4} fill="var(--body)" stroke="var(--edge)" />
      <rect x={128} y={95} width={54} height={10} rx={3} fill="#e8edf3" stroke="var(--edge)" />
      <rect x={128} y={95} width={10} height={10} rx={2} fill={METAL} />
      <rect x={172} y={95} width={10} height={10} rx={2} fill={METAL} />
      <rect x={308} y={139} width={40} height={22} rx={6} fill="var(--w-red)" stroke="var(--edge)" />
      <path d="M 330 150 H 346" stroke={METAL} strokeWidth={4} />
      <Part name="Tip" x={38} y={48} to={[37, 97]} />
      <Dim a={[28, 124]} b={[44, 124]} text="4 mm at most" side={17} />
      <Part name="Barrier" x={92} y={48} to={[87, 80]} />
      <Part name="Fuse" x={155} y={48} to={[155, 95]} />
      <Part name="Lead" x={258} y={66} to={[262, 106]} />
      <Part name="Shroud" x={326} y={112} to={[326, 140]} />
    </>
  ),
  gland: (
    <>
      <rect x={0} y={78} width={104} height={44} rx={4} fill="var(--w-black)" stroke="var(--edge)" />
      {each(9, (i) => (
        <path d={`M ${100 + i * 0.001} ${84 + i * 4} L ${172} ${72 + i * 7}`} stroke={METAL} strokeWidth={2.6} />
      ))}
      <rect x={104} y={86} width={176} height={28} rx={3} fill="#4b5563" stroke="var(--edge)" />
      {each(7, (i) => (
        <path d={`M ${104} ${88 + i * 4} L ${160} ${88 + i * 4}`} stroke={METAL} strokeWidth={2.2} />
      ))}
      <path d="M 52 70 H 96 L 116 58 H 122 V 78 H 52 Z M 52 130 H 96 L 116 142 H 122 V 122 H 52 Z" fill="#3c4450" stroke="var(--edge)" strokeWidth={1.4} opacity={0.82} />
      <path d="M 122 56 H 164 V 74 L 134 82 H 122 Z M 122 144 H 164 V 126 L 134 118 H 122 Z" fill="var(--brass)" stroke="rgba(0,0,0,.4)" />
      <path d="M 152 84 L 176 72 V 86 H 152 Z M 152 116 L 176 128 V 114 H 152 Z" fill="#e2c486" stroke="rgba(0,0,0,.45)" />
      <path d="M 166 56 H 206 V 62 H 214 V 84 H 178 V 70 H 166 Z M 166 144 H 206 V 138 H 214 V 116 H 178 V 130 H 166 Z" fill="var(--brass)" stroke="rgba(0,0,0,.4)" />
      <path d="M 215 44 H 221 V 84 H 215 Z M 215 156 H 221 V 116 H 215 Z" fill={METAL} stroke="var(--edge)" />
      <rect x={222} y={4} width={9} height={80} fill="var(--case)" opacity={0.75} />
      <rect x={222} y={116} width={9} height={80} fill="var(--case)" opacity={0.75} />
      <path d="M 232 62 H 246 V 84 H 232 Z M 232 138 H 246 V 116 H 232 Z" fill="var(--brass)" stroke="rgba(0,0,0,.4)" />
      <path d="M 214 78 H 250 V 85 H 214 Z M 214 122 H 250 V 115 H 214 Z" fill="var(--brass)" stroke="rgba(0,0,0,.35)" />
      <Wire d="M 280 92 C 310 92, 316 70, 354 70" tone="brown" />
      <Wire d="M 280 100 H 354" tone="black" />
      <Wire d="M 280 108 C 310 108, 316 130, 354 130" tone="grey" />
      <Part name="Outer sheath" x={26} y={36} to={[20, 80]} wide={50} />
      <Part name="Shroud" x={78} y={24} to={[84, 72]} />
      <Part name="Back nut" x={134} y={16} to={[140, 60]} wide={60} />
      <Part name="Body" x={192} y={16} to={[190, 60]} wide={50} />
      <Part name="Locknut" x={272} y={40} to={[242, 66]} at="start" />
      <Part name="Armour" x={60} y={178} to={[118, 112]} />
      <Part name="Cone" x={124} y={180} to={[166, 121]} />
      <Part name="Earth tag" x={184} y={180} to={[218, 146]} wide={60} />
      <Part name="Inner sheath" x={286} y={164} to={[262, 112]} wide={90} />
    </>
  ),
  joist: (
    <>
      <path d="M 0 150 H 24 V 196 H 0 Z M 300 150 H 324 V 196 H 300 Z" fill="var(--case)" opacity={0.5} />
      <path d="M 4 62 H 44 V 73 H 58 V 62 H 268 V 73 H 282 V 62 H 320 V 150 H 4 Z" fill="#c79a5f" stroke="rgba(0,0,0,.45)" strokeWidth={1.4} />
      {each(3, (i) => (
        <path d={`M 8 ${84 + i * 22} C 110 ${80 + i * 22}, 210 ${90 + i * 22}, 316 ${84 + i * 22}`} stroke="rgba(80,45,10,.28)" fill="none" />
      ))}
      <rect x={93} y={95} width={41} height={22} fill="var(--lit)" opacity={0.5} />
      <rect x={190} y={95} width={41} height={22} fill="var(--lit)" opacity={0.5} />
      <path d="M 4 106 H 320" stroke="rgba(0,0,0,.55)" strokeDasharray="9 4 2 4" />
      {[113, 210].map((x) => (
        <circle key={x} cx={x} cy={106} r={10} fill="var(--panel)" stroke="rgba(0,0,0,.5)" />
      ))}
      <path d="M 43 46 V 62 M 93 46 V 95 M 134 117 V 164 M 93 117 V 164" className="sh-line" strokeWidth={0.8} opacity={0.6} />
      <Dim a={[43, 46]} b={[93, 46]} text="0.07 to 0.25 of the span" side={-16} x={12} />
      <Dim a={[93, 164]} b={[134, 164]} text="0.25 to 0.4 of the span" side={17} x={36} />
      <Dim a={[334, 62]} b={[334, 150]} text="" />
      <Part name="Notches" x={222} y={34} to={[274, 68]} />
      <Part name="Holes" x={210} y={178} to={[210, 112]} />
      <Part name="Middle of the joist" x={266} y={178} to={[266, 106]} wide={58} />
      <Part name="Depth" x={334} y={40} to={[334, 62]} wide={50} />
    </>
  ),
  bathroom: (
    <>
      <rect x={58} y={35} width={116} height={153} fill="#4a90e2" opacity={0.3} />
      <rect x={174} y={35} width={41} height={153} fill="#3bb58a" opacity={0.3} />
      <path d="M 58 24 V 188 H 358 M 58 24 H 358" className="sh-line" strokeWidth={2.4} />
      <path d="M 58 35 H 215 V 188 M 174 35 V 188" className="sh-line" strokeWidth={1} strokeDasharray="4 4" />
      <path d="M 62 150 H 170 V 164 C 170 180, 160 184, 150 184 H 82 C 70 184, 62 178, 62 164 Z" className="sh-body" strokeWidth={2} />
      <path d="M 68 154 H 164 V 163 C 164 174, 156 178, 148 178 H 84 C 74 178, 68 172, 68 163 Z" fill="#4a90e2" opacity={0.6} />
      <path d="M 60 62 H 78 M 72 62 L 70 70 H 86 L 84 62" className="sh-line" />
      <Part name="Zone 0" x={116} y={166} />
      <Part name="Zone 1" x={118} y={100} />
      <Part name="Zone 2" x={195} y={100} />
      <Part name="Outside the zones" x={286} y={84} wide={110} />
      <Dim a={[44, 35]} b={[44, 188]} text="2.25 m" side={-6} />
      <Dim a={[174, 134]} b={[215, 134]} text="0.6 m" />
      <Dim a={[174, 158]} b={[344, 158]} text="2.5 m to a socket" side={15} x={224} />
      <rect x={336} y={126} width={18} height={18} rx={3} className="sh-back" />
      <path d="M 345 130 v 4 M 340 139 h 4 M 346 139 h 4" className="sh-line" />
    </>
  ),
  trench: (
    <>
      <path d="M 0 34 H 92 V 190 H 262 V 34 H 360 V 200 H 0 Z" fill="#7a5a3a" opacity={0.55} />
      <path d="M 92 34 H 262 V 138 H 92 Z" fill="#a07a50" opacity={0.42} />
      <path d="M 92 138 H 262 V 190 H 92 Z" fill="#e3c98c" opacity={0.85} />
      <path d="M 0 34 H 360" stroke="#4f9d4a" strokeWidth={5} />
      <path d="M 118 88 H 236" stroke="#f2d62e" strokeWidth={8} />
      <path d="M 118 88 H 236" stroke="#15181c" strokeWidth={8} strokeDasharray="4 18" />
      <circle cx={177} cy={164} r={13} fill="var(--w-black)" stroke="var(--edge)" strokeWidth={2} />
      <circle cx={177} cy={164} r={8.5} fill="none" stroke={METAL} strokeWidth={2.6} strokeDasharray="2.6 1.8" />
      <circle cx={177} cy={164} r={5} fill="#4b5563" />
      <Dim a={[284, 36]} b={[284, 152]} text="Depth" />
      <path d="M 190 152 H 284" className="sh-line" strokeWidth={0.8} opacity={0.6} />
      <Part name="Tape" x={72} y={72} to={[124, 88]} at="end" />
      <Part name="Backfill" x={72} y={114} to={[118, 118]} at="end" />
      <Part name="Sand" x={72} y={150} to={[112, 150]} at="end" />
      <Part name="Cable" x={72} y={180} to={[168, 168]} at="end" />
    </>
  ),
  stakes: (
    <>
      <path d="M 0 104 H 360 V 200 H 0 Z" fill="#7a5a3a" opacity={0.42} />
      <path d="M 0 104 H 360" stroke="#4f9d4a" strokeWidth={4} />
      <LeadTo d="M 44 62 C 44 84, 40 84, 40 96" tone="green" />
      <LeadTo d="M 66 62 C 70 96, 190 60, 190 96" tone="black" />
      <LeadTo d="M 88 60 C 120 76, 322 40, 322 96" tone="red" />
      <path d="M 40 92 V 172" stroke="var(--edge)" strokeWidth={8} strokeLinecap="round" />
      <path d="M 40 92 V 172" stroke="#c88a4a" strokeWidth={5.6} strokeLinecap="round" />
      {[162, 218].map((x) => (
        <path key={x} d={`M ${x} 94 V 136`} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" opacity={0.32} strokeDasharray="4 5" />
      ))}
      {[190, 322].map((x) => (
        <path key={x} d={`M ${x} 92 V 136`} stroke={METAL} strokeWidth={5} strokeLinecap="round" />
      ))}
      <rect x={26} y={12} width={80} height={52} rx={8} className="sh-body" />
      <rect x={34} y={19} width={64} height={24} rx={4} className="sh-lcd" />
      <Part name="Tester" x={134} y={20} to={[106, 26]} at="start" />
      <Part name="Electrode" x={64} y={186} to={[42, 164]} at="start" wide={70} />
      <Part name="Inner stake" x={190} y={166} to={[190, 138]} />
      <Part name="Moved stake" x={256} y={172} to={[219, 134]} wide={44} />
      <Part name="Outer stake" x={318} y={160} to={[322, 138]} wide={76} />
    </>
  ),
  breaker: (
    <>
      <rect x={126} y={4} width={108} height={192} rx={8} className="sh-body" />
      <rect x={134} y={34} width={92} height={128} rx={5} className="sh-back" />
      <text x={180} y={62} textAnchor="middle" className="sh-num" style={{ fontSize: 22, fontWeight: 800 }}>
        B32
      </text>
      <rect x={140} y={72} width={38} height={15} rx={2} className="sh-faint" />
      <text x={159} y={83} textAnchor="middle" className="sh-num" style={{ fontSize: 10.5 }}>
        6000
      </text>
      <text x={202} y={83} textAnchor="middle" className="sh-num" style={{ fontSize: 9 }}>
        30 mA
      </text>
      <rect x={140} y={93} width={38} height={18} rx={2} className="sh-faint" />
      <path d="M 145 102 q 4 -8 8 0 q 4 8 8 0 M 164 106 q 3.5 -10 7 0" className="sh-line" strokeWidth={1.5} />
      <rect x={164} y={118} width={32} height={34} rx={4} fill="var(--dim)" />
      <rect x={168} y={121} width={24} height={13} rx={3} fill="var(--back)" />
      <rect x={201} y={96} width={18} height={15} rx={3} fill="var(--lit)" />
      <text x={210} y={107} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 10 }}>
        T
      </text>
      <text x={180} y={176} textAnchor="middle" className="sh-dim" style={{ fontSize: 9.5 }}>
        BS EN 61009-1
      </text>
      <circle cx={180} cy={18} r={7} className="sh-brass" />
      <Part name="Rating" x={104} y={52} to={[156, 56]} at="end" />
      <Part name="Breaking capacity" x={104} y={84} to={[142, 80]} at="end" />
      <Part name="RCD type" x={104} y={122} to={[142, 104]} at="end" />
      <Part name="Trip current" x={256} y={66} to={[223, 79]} at="start" />
      <Part name="Test button" x={256} y={110} to={[218, 104]} at="start" />
      <Part name="Standard" x={256} y={172} to={[222, 173]} at="start" />
    </>
  ),
  cable: (
    <>
      <Wire d="M 128 92 C 170 92, 176 50, 232 50 H 296" tone="brown" thick={10} />
      <Wire d="M 128 108 C 170 108, 176 150, 232 150 H 296" tone="blue" thick={10} />
      <path d="M 296 50 H 326 M 296 150 H 326 M 128 100 H 326" stroke="#c88a4a" strokeWidth={6} strokeLinecap="round" />
      <Wire d="M 158 100 H 300" tone="green" thick={9} />
      <rect x={0} y={72} width={140} height={56} rx={14} fill="var(--w-grey)" stroke="var(--edge)" strokeWidth={1.6} />
      <path d="M 8 84 H 128" stroke="rgba(255,255,255,.3)" strokeWidth={4} strokeLinecap="round" />
      <Part name="Sheath" x={64} y={40} to={[64, 78]} />
      <Part name="Line" x={236} y={20} to={[236, 46]} />
      <Part name="Neutral" x={236} y={180} to={[236, 154]} />
      <Part name="Sleeve" x={196} y={76} to={[214, 97]} />
      <Part name="Earth" x={340} y={76} to={[318, 98]} wide={40} />
    </>
  ),
  lockoff: (
    <>
      <rect x={20} y={28} width={196} height={164} rx={10} className="sh-body" />
      {[34, 94, 154].map((x, i) => (
        <g key={x}>
          <rect x={x} y={44} width={50} height={132} rx={5} className="sh-back" />
          <rect x={x + 13} y={i === 1 ? 104 : 84} width={24} height={30} rx={3} fill={i === 1 ? 'var(--good)' : 'var(--wrong)'} />
          <text x={x + 25} y={i === 1 ? 123 : 103} textAnchor="middle" className="sh-white" style={{ fontSize: 9.5 }}>
            {i === 1 ? 'Off' : 'On'}
          </text>
        </g>
      ))}
      <path d="M 97 92 H 141 V 146 H 128 V 158 H 110 V 146 H 97 Z M 106 102 V 136 H 132 V 102 Z" fill="var(--w-red)" fillRule="evenodd" stroke="var(--edge)" strokeWidth={1.4} />
      <circle cx={119} cy={152} r={3} fill="var(--back)" />
      <path d="M 109 170 V 160 A 10 10 0 0 1 129 160 V 170" fill="none" stroke={METAL} strokeWidth={4.4} />
      <rect x={103} y={166} width={32} height={26} rx={5} fill="var(--lit)" stroke="var(--edge)" strokeWidth={1.4} />
      <circle cx={119} cy={177} r={3} fill="var(--w-black)" />
      <path d="M 119 178 V 185" stroke="var(--w-black)" strokeWidth={2.4} />
      <path d="M 129 160 C 170 158, 204 112, 236 100" className="sh-line" />
      <g transform="rotate(4 280 108)">
        <path d="M 236 84 H 346 V 146 H 236 L 228 115 Z" fill="#fff4d6" stroke="var(--edge)" strokeWidth={1.4} />
        <circle cx={239} cy={115} r={3.6} fill="none" stroke="#7a6a3a" />
        <text x={293} y={108} textAnchor="middle" style={{ fontSize: 11.5, fill: '#8a1020', fontWeight: 800 }}>
          Do not switch on
        </text>
        <path d="M 252 122 H 334 M 252 134 H 312" stroke="#7a6a3a" strokeWidth={1.4} />
      </g>
      <Part name="Breaker" x={60} y={14} to={[108, 54]} />
      <Part name="Lock-off" x={142} y={14} to={[136, 96]} />
      <Part name="Lock" x={232} y={182} to={[134, 180]} at="start" />
      <Part name="Tag" x={300} y={178} to={[292, 146]} />
    </>
  ),
}

export function Cutaway({ s }: { s: Extract<Show, { t: 'parts' }> }) {
  return <Lit.Provider value={s.lit?.length ? s.lit : undefined}>{DRAWN[s.of]}</Lit.Provider>
}
/** Every one of them has all of its parts named in its drawing: what a test goes by. */
export const partsOf = (of: Kind): readonly string[] => CUTAWAYS[of].parts
