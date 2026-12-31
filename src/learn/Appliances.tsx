// What is looked at when an appliance is tested: its plug with the cover off, the plate that says what it is, the marks of the three classes, the
// label that goes on it, a lead with sockets at the end of it, and the door of a microwave. Their names, and those of their parts, are in src/model/shows.ts with the rest of them.

import type { ReactNode } from 'react'
import type { Cutaway as Kind } from '../model/shows'
import { each, Mark, Wire, Words } from './draw'
import { METAL, Part } from './part'

const Brass = ({ x, y }: { x: number; y: number }) => (
  <>
    <rect x={x - 10} y={y - 9} width={20} height={18} rx={3} className="sh-brass" />
    <circle cx={x} cy={y} r={4.4} fill="rgba(0,0,0,.35)" />
    <path d={`M ${x - 3} ${y - 3} L ${x + 3} ${y + 3}`} stroke="var(--brass)" strokeWidth={1.4} />
  </>
)
/** One square inside another: the mark of something with no need of an earth. */
const Double = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <rect x={x - r} y={y - r} width={r * 2} height={r * 2} className="sh-line" strokeWidth={2.4} />
    <rect x={x - r * 0.52} y={y - r * 0.52} width={r * 1.04} height={r * 1.04} className="sh-line" strokeWidth={2.4} />
  </>
)
const Row = ({ x, y, w, say, is }: { x: number; y: number; w: number; say: string; is: string }) => (
  <>
    <text x={x} y={y} style={{ fontSize: 9.5, fill: '#4a5563', fontWeight: 600 }}>
      {say}
    </text>
    <text x={x + w} y={y} textAnchor="end" className="sh-num" style={{ fontSize: 11, fill: '#15181c' }}>
      {is}
    </text>
    <path d={`M ${x} ${y + 5} H ${x + w}`} stroke="rgba(0,0,0,.18)" />
  </>
)

export const APPLIANCES = {
  plug: (
    <>
      <path d="M 122 134 V 200" className="sh-case" strokeWidth={22} strokeLinecap="butt" />
      <path d="M 122 134 V 200" className="sh-wire" stroke="var(--w-grey)" strokeWidth={19} strokeLinecap="butt" />
      <path d="M 74 8 H 170 Q 186 8 186 24 V 92 Q 186 108 168 118 L 146 136 H 98 L 76 118 Q 58 108 58 92 V 24 Q 58 8 74 8 Z" className="sh-body" />
      <Wire d="M 116 136 C 116 116, 84 118, 84 92" tone="blue" />
      <Wire d="M 122 136 C 122 100, 122 80, 122 46" tone="green" />
      <Wire d="M 128 136 C 128 118, 158 120, 158 96" tone="brown" />
      <Brass x={122} y={36} />
      <Brass x={84} y={84} />
      <Brass x={158} y={88} />
      <rect x={151} y={28} width={15} height={48} rx={4} fill="#f3efe4" stroke="var(--edge)" />
      <path d="M 151 38 V 32 Q 151 28 155 28 H 162 Q 166 28 166 32 V 38 Z M 151 66 V 72 Q 151 76 155 76 H 162 Q 166 76 166 72 V 66 Z" fill={METAL} stroke="var(--edge)" />
      <rect x={98} y={116} width={48} height={14} rx={4} className="sh-back" />
      {[104, 140].map((x) => (
        <circle key={x} cx={x} cy={123} r={3} fill={METAL} stroke="var(--edge)" />
      ))}
      <path d="M 262 48 H 280 Q 290 48 290 58 V 126 Q 290 136 280 136 H 262 Q 252 136 252 126 V 58 Q 252 48 262 48 Z" className="sh-body" />
      <rect x={290} y={62} width={50} height={9} rx={2} fill={METAL} stroke="var(--edge)" />
      <rect x={290} y={108} width={38} height={9} rx={2} fill={METAL} stroke="var(--edge)" />
      <rect x={290} y={107} width={19} height={11} rx={1.5} fill="var(--w-black)" stroke="var(--edge)" />
      <Part name="Earth" x={26} y={26} to={[112, 35]} wide={46} />
      <Part name="Neutral" x={26} y={66} to={[74, 82]} wide={52} />
      <Part name="Cord grip" x={34} y={156} to={[102, 125]} wide={60} />
      <Part name="Fuse" x={214} y={26} to={[166, 48]} wide={40} />
      <Part name="Line" x={216} y={92} to={[168, 88]} wide={40} />
      <Part name="Sleeved pins" x={300} y={164} to={[300, 118]} wide={90} />
    </>
  ),
  plate: (
    <>
      <rect x={86} y={18} width={188} height={164} rx={8} fill="#e7eaee" stroke="var(--edge)" strokeWidth={1.6} />
      {[[96, 28], [264, 28], [96, 172], [264, 172]].map(([x, y]) => (
        <circle key={`${x}.${y}`} cx={x} cy={y} r={3} fill={METAL} stroke="rgba(0,0,0,.4)" />
      ))}
      <g style={{ ['--ink' as string]: '#15181c' }}>
        <Row x={106} y={58} w={148} say="Volts" is="220-240 V" />
        <Row x={106} y={82} w={148} say="Power" is="900 W" />
        <Row x={106} y={106} w={148} say="Serial no." is="000 0000" />
        <Double x={124} y={146} r={15} />
        <text x={186} y={150} style={{ fontSize: 10, fill: '#4a5563' }}>
          Not for use wet
        </text>
      </g>
      <Part name="Volts" x={52} y={46} to={[104, 54]} wide={50} />
      <Part name="Power" x={310} y={76} to={[256, 79]} wide={50} />
      <Part name="Serial number" x={318} y={128} to={[256, 106]} wide={56} />
      <Part name="Class mark" x={44} y={138} to={[106, 146]} wide={56} />
    </>
  ),
  classes: (
    <>
      {each(3, (i) => (
        <rect x={4 + i * 119} y={6} width={114} height={188} rx={12} className="sh-back" />
      ))}
      <circle cx={61} cy={56} r={26} className="sh-line" strokeWidth={2.4} />
      <path d="M 61 38 V 56 M 46 56 H 76 M 51 63 H 71 M 56 70 H 66" className="sh-line" strokeWidth={2.6} />
      <Double x={180} y={56} r={25} />
      <path d="M 299 26 L 329 56 L 299 86 L 269 56 Z M 292 47 V 65 M 299 47 V 65 M 306 47 V 65" className="sh-line" strokeWidth={2.4} />
      <Part name="Class I" x={61} y={106} wide={90} />
      <Part name="Class II" x={180} y={106} wide={90} />
      <Part name="Class III" x={299} y={106} wide={90} />
      <Words x={61} y={150} wide={102} size={10.5} most={4} cls="sh-dim">
        The metal is earthed through its lead. Often it has no mark
      </Words>
      <Words x={180} y={150} wide={102} size={10.5} most={4} cls="sh-dim">
        Two layers of insulation, and no need of an earth
      </Words>
      <Words x={299} y={150} wide={102} size={10.5} most={4} cls="sh-dim">
        Extra-low voltage, from a supply that is made to be safe
      </Words>
    </>
  ),
  'pat-label': (
    <>
      {([['#1f7a3d', 'PASSED', 96], ['#c42132', 'FAILED', 264]] as const).map(([ink, say, x]) => (
        <g key={say}>
          <rect x={x - 76} y={26} width={152} height={132} rx={9} fill="#fbfbf7" stroke="var(--edge)" strokeWidth={1.6} />
          <path d={`M ${x - 76} 60 V 35 A 9 9 0 0 1 ${x - 67} 26 H ${x + 67} A 9 9 0 0 1 ${x + 76} 35 V 60 Z`} fill={ink} />
          <text x={x + 8} y={48.6} textAnchor="middle" style={{ fontSize: 15, fontWeight: 800, fill: '#fff' }}>
            {say}
          </text>
          <circle cx={x - 52} cy={43} r={10} fill="#fff" />
          <Mark x={x - 52} y={43} good={say === 'PASSED'} r={8} />
        </g>
      ))}
      <Row x={32} y={80} w={128} say="Number" is="055" />
      <Row x={32} y={106} w={128} say="Date" is="12/03/27" />
      <Row x={32} y={132} w={128} say="Tested by" is="S. C." />
      <Row x={200} y={80} w={128} say="Number" is="060" />
      <Row x={200} y={106} w={128} say="Date" is="12/03/27" />
      <text x={264} y={138} textAnchor="middle" style={{ fontSize: 14, fontWeight: 800, fill: '#c42132' }}>
        DO NOT USE
      </text>
      <Part name="Passed" x={60} y={12} to={[84, 26]} />
      <Part name="Failed" x={300} y={12} to={[276, 26]} />
      <Part name="Number" x={180} y={176} to={[162, 80]} wide={60} />
      <Part name="Date" x={42} y={182} to={[42, 110]} wide={40} />
      <Part name="Tested by" x={108} y={182} to={[126, 137]} wide={70} />
    </>
  ),
  extension: (
    <>
      <path d="M 56 118 C 56 176, 74 172, 106 172 H 256 C 300 172, 196 122, 172 96 C 164 88, 166 82, 182 82" className="sh-case" strokeWidth={13} />
      <path d="M 56 118 C 56 176, 74 172, 106 172 H 256 C 300 172, 196 122, 172 96 C 164 88, 166 82, 182 82" className="sh-wire" stroke="var(--w-grey)" strokeWidth={10} />
      <path d="M 38 52 H 66 Q 76 52 76 62 V 104 Q 76 114 66 118 H 46 Q 38 116 38 106 Z" className="sh-body" />
      <path d="M 48 118 H 64 L 62 132 H 50 Z" className="sh-back" />
      <rect x={6} y={62} width={32} height={8} rx={2} fill={METAL} stroke="var(--edge)" />
      <rect x={14} y={96} width={24} height={8} rx={2} fill={METAL} stroke="var(--edge)" />
      <rect x={26} y={95} width={12} height={10} rx={1.5} fill="var(--w-black)" stroke="var(--edge)" />
      <rect x={104} y={158} width={150} height={28} rx={6} className="sh-case" fill="var(--case)" />
      <rect x={106} y={160} width={146} height={24} rx={5} fill="var(--w-grey)" />
      <text x={179} y={176} textAnchor="middle" className="sh-num" style={{ fontSize: 12, fill: '#15181c' }}>
        H05VV-F 3G1.25
      </text>
      <path d="M 180 74 H 194 V 90 H 180 Z" className="sh-back" />
      <rect x={192} y={48} width={160} height={68} rx={12} className="sh-body" />
      {each(3, (i) => (
        <g transform={`translate(${222 + i * 46} 82)`}>
          <rect x={-19} y={-23} width={38} height={46} rx={6} className="sh-back" />
          <rect x={-3} y={-15} width={6} height={11} rx={1} className="sh-ink" fill="var(--ink)" />
          <rect x={-13} y={5} width={9} height={5} rx={1} fill="var(--ink)" />
          <rect x={4} y={5} width={9} height={5} rx={1} fill="var(--ink)" />
        </g>
      ))}
      <Part name="Plug" x={57} y={34} to={[57, 54]} wide={50} />
      <Part name="Cord grips" x={126} y={134} to={[64, 126]} wide={90} />
      <Part name="Size" x={300} y={186} to={[252, 178]} wide={40} />
      <Part name="Lead" x={122} y={56} to={[168, 88]} wide={40} />
      <Part name="Sockets" x={272} y={32} to={[272, 50]} wide={60} />
    </>
  ),
  microwave: (
    <>
      <rect x={138} y={34} width={214} height={132} rx={8} className="sh-body" />
      <rect x={150} y={50} width={128} height={98} rx={4} fill="#20262e" stroke="var(--edge)" />
      <ellipse cx={214} cy={136} rx={46} ry={7} fill="#cfe0ea" opacity={0.75} />
      <rect x={288} y={50} width={54} height={98} rx={5} className="sh-back" />
      <rect x={294} y={57} width={42} height={16} rx={2} className="sh-lcd" />
      {each(9, (i) => (
        <rect x={295 + (i % 3) * 15} y={82 + Math.floor(i / 3) * 13} width={10} height={8} rx={2} fill="var(--edge)" />
      ))}
      <path d="M 288 26 h 6 M 298 26 h 6 M 308 26 h 6 M 318 26 h 6 M 328 26 h 6" className="sh-faint" strokeWidth={3} />
      <path d="M 138 38 L 58 20 V 182 L 138 162 Z" className="sh-body" />
      <path d="M 128 48 L 68 35 V 167 L 128 152 Z" fill="none" stroke="#7a828d" strokeWidth={5} strokeLinejoin="round" />
      <path d="M 119 60 L 78 51 V 151 L 119 141 Z" fill="#20262e" opacity={0.85} />
      {each(4, (i) => (
        <path d={`M ${84 + i * 9} ${56 + i * 2} V ${146 - i * 2}`} stroke="#8b94a0" strokeWidth={1.4} strokeDasharray="1.6 3.4" />
      ))}
      <path d="M 58 58 H 46 V 66 H 51 M 58 138 H 46 V 146 H 51" fill="none" stroke={METAL} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={134} y={46} width={8} height={16} rx={2} fill={METAL} stroke="var(--edge)" />
      <rect x={134} y={138} width={8} height={16} rx={2} fill={METAL} stroke="var(--edge)" />
      <Part name="Latches" x={24} y={102} to={[46, 68]} wide={48} />
      <Part name="Seal" x={40} y={12} to={[69, 40]} wide={40} />
      <Part name="Hinges" x={160} y={186} to={[139, 154]} wide={60} />
      <Part name="Window" x={92} y={192} to={[98, 146]} wide={60} />
      <Part name="Plate" x={232} y={182} to={[222, 140]} wide={50} />
      <Part name="Vents" x={326} y={10} to={[312, 24]} wide={50} />
    </>
  ),
} satisfies Partial<Record<Kind, ReactNode>>
