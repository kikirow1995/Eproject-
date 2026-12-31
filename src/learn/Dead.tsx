// The cutaways of making things dead and of what is earthed: the way in from the main fuse to the board, one thing locked off by two people, and a
// bond on a pipe. Each has its name and the names of its parts in src/model/shows.ts, as the rest of them have.

import { type ReactNode, useContext } from 'react'
import type { Cutaway as Kind } from '../model/shows'
import { Wire, each } from './draw'
import { Dim, Lit, METAL, Part } from './part'

/** What is lit up along the whole of it, and not only pointed to: on these it is where the danger is that has to be seen. */
function Glow({ by, d }: { by: string; d: string }) {
  const lit = useContext(Lit)
  return lit?.includes(by) ? <path d={d} fill="none" stroke="var(--wrong)" strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" opacity={0.3} /> : null
}
const Lock = ({ x, y, ink }: { x: number; y: number; ink: string }) => (
  <>
    <path d={`M ${x - 9} ${y} V ${y - 16} A 9 9 0 0 1 ${x + 9} ${y - 16} V ${y}`} fill="none" stroke="var(--edge)" strokeWidth={6} />
    <path d={`M ${x - 9} ${y} V ${y - 16} A 9 9 0 0 1 ${x + 9} ${y - 16} V ${y}`} fill="none" stroke={METAL} strokeWidth={4.4} />
    <rect x={x - 16} y={y - 2} width={32} height={27} rx={5} fill={ink} stroke="var(--edge)" strokeWidth={1.4} />
    <circle cx={x} cy={y + 9} r={3} fill="var(--w-black)" />
    <path d={`M ${x} ${y + 10} V ${y + 17}`} stroke="var(--w-black)" strokeWidth={2.4} />
  </>
)

// line and neutral, from the main fuse up to the meter, and from there through the isolator and round under the board to the main switch
const IN = ['M 24 116 V 104 Q 24 98 30 98 H 82 Q 88 98 88 92 V 80', 'M 40 116 V 112 Q 40 106 46 106 H 92 Q 98 106 98 100 V 80']
const ON = ['M 124 80 V 92 Q 124 98 130 98 H 196 Q 202 98 202 104 V 148 Q 202 154 208 154 H 230 Q 236 154 236 148 V 126', 'M 114 80 V 100 Q 114 106 120 106 H 188 Q 194 106 194 112 V 156 Q 194 162 200 162 H 242 Q 248 162 248 156 V 126']

export const DEAD = {
  intake: (
    <>
      {[...IN, ...ON].map((d) => (
        <Glow key={d} by="Tails" d={d} />
      ))}
      <path d="M 32 200 V 170" stroke="var(--case)" strokeWidth={17} />
      <path d="M 32 200 V 170" stroke="var(--w-black)" strokeWidth={14} />
      {[...IN, ...ON].map((d, i) => (
        <Wire key={d} d={d} tone={i % 2 ? 'blue' : 'brown'} thick={5} />
      ))}
      <rect x={8} y={114} width={48} height={58} rx={5} fill="#3c4450" stroke="var(--edge)" strokeWidth={1.6} />
      <rect x={16} y={122} width={32} height={26} rx={3} fill="#59636f" stroke="var(--edge)" />
      <path d="M 24 148 C 22 158, 34 160, 33 153" fill="none" stroke={METAL} strokeWidth={1.6} />
      <circle cx={33} cy={154} r={4} fill="var(--w-red)" stroke="var(--edge)" />
      <rect x={72} y={24} width={68} height={58} rx={6} className="sh-body" strokeWidth={1.8} />
      <rect x={81} y={33} width={50} height={18} rx={3} className="sh-lcd" />
      <text x={106} y={46} textAnchor="middle" className="sh-on-lcd sh-num" style={{ fontSize: 10 }}>
        kWh
      </text>
      <path d="M 80 70 H 132" className="sh-faint" />
      <rect x={148} y={78} width={34} height={48} rx={5} className="sh-back" strokeWidth={1.8} />
      <rect x={158} y={90} width={14} height={22} rx={3} fill="var(--w-red)" />
      <rect x={216} y={32} width={138} height={106} rx={9} className="sh-body" />
      <rect x={228} y={52} width={28} height={74} rx={4} className="sh-back" />
      <rect x={235} y={78} width={14} height={22} rx={3} fill="var(--w-red)" />
      <path d="M 256 62 H 340" stroke="var(--brass)" strokeWidth={5} />
      {each(6, (i) => (
        <>
          <rect x={260 + i * 14} y={52} width={12} height={74} rx={3} className="sh-back" />
          <rect x={263 + i * 14} y={80} width={6} height={18} rx={1.6} fill="var(--dim)" />
        </>
      ))}
      <Part name="Main fuse" x={64} y={142} to={[50, 136]} at="start" />
      <Part name="Meter" x={106} y={12} to={[106, 25]} />
      <Part name="Isolator" x={165} y={56} to={[165, 79]} />
      <Part name="Tails" x={150} y={152} to={[193, 136]} />
      <Part name="Main switch" x={242} y={14} to={[242, 52]} />
      <Part name="Circuits" x={318} y={14} to={[302, 52]} />
    </>
  ),
  hasp: (
    <>
      <rect x={14} y={26} width={104} height={120} rx={10} className="sh-body" />
      <circle cx={62} cy={82} r={30} className="sh-back" strokeWidth={1.8} />
      <rect x={34} y={74} width={64} height={16} rx={5} fill="var(--w-red)" stroke="var(--edge)" />
      <circle cx={90} cy={82} r={4.4} fill="var(--back)" />
      <text x={62} y={132} textAnchor="middle" style={{ fontSize: 13, fontWeight: 800 }}>
        Off
      </text>
      <path d="M 90 82 C 92 56, 136 52, 140 78 C 142 98, 98 108, 90 82" fill="none" stroke="var(--edge)" strokeWidth={8} />
      <path d="M 90 82 C 92 56, 136 52, 140 78 C 142 98, 98 108, 90 82" fill="none" stroke={METAL} strokeWidth={6} />
      <rect x={134} y={66} width={136} height={36} rx={7} fill="#c8433f" stroke="var(--edge)" strokeWidth={1.6} />
      {each(5, (i) => (
        <circle cx={154 + i * 24} cy={86} r={5} fill="var(--back)" stroke="var(--edge)" />
      ))}
      <Lock x={178} y={112} ink="var(--lit)" />
      <Lock x={250} y={112} ink="var(--w-blue)" />
      {[178, 250].map((x) => (
        <g key={x}>
          <path d={`M ${x + 9} 100 C ${x + 24} 112, ${x + 22} 134, ${x + 6} 144`} className="sh-line" strokeWidth={1.2} />
          <rect x={x - 24} y={144} width={50} height={26} rx={3} fill="#fff4d6" stroke="var(--edge)" strokeWidth={1.2} />
          <path d={`M ${x - 17} 153 H ${x + 19} M ${x - 17} 161 H ${x + 8}`} stroke="#7a6a3a" strokeWidth={1.4} />
        </g>
      ))}
      <Part name="Isolator" x={62} y={14} to={[62, 40]} />
      <Part name="Hasp" x={206} y={40} to={[206, 68]} />
      <Part name="Your lock" x={110} y={172} to={[162, 133]} />
      <Part name="Their lock" x={312} y={112} to={[267, 120]} />
      <Part name="Tags" x={312} y={158} to={[277, 157]} />
    </>
  ),
  bond: (
    <>
      <path d="M 88 72 H 352" stroke="var(--edge)" strokeWidth={17} />
      <path d="M 88 72 H 352" stroke="#c88a4a" strokeWidth={14} />
      <path d="M 304 76 V 200" stroke="var(--edge)" strokeWidth={17} />
      <path d="M 304 74 V 200" stroke="#c88a4a" strokeWidth={14} />
      <rect x={10} y={34} width={82} height={84} rx={8} className="sh-body" strokeWidth={1.8} />
      <rect x={22} y={46} width={58} height={20} rx={3} className="sh-lcd" />
      <text x={51} y={60} textAnchor="middle" className="sh-on-lcd sh-num" style={{ fontSize: 10 }}>
        m³
      </text>
      <Wire d="M 176 92 C 176 134, 150 150, 120 150 H 8" tone="green" thick={7} />
      <path d="M 168 60 H 184 V 90 H 168 Z" fill={METAL} stroke="var(--edge)" strokeWidth={1.4} />
      <rect x={164} y={84} width={24} height={13} rx={3} fill={METAL} stroke="var(--edge)" strokeWidth={1.4} />
      <circle cx={176} cy={90.5} r={3.6} className="sh-brass" />
      <path d="M 180 62 C 190 50, 196 48, 204 44" className="sh-line" strokeWidth={1.2} />
      <rect x={202} y={3} width={102} height={43} rx={4} fill="#f2f6ea" stroke="var(--edge)" strokeWidth={1.2} />
      {/* the words of the label itself, 514.13.1 of BS 7671, as they are printed on it */}
      {['Safety electrical', 'connection', 'Do not remove'].map((x, i) => (
        <text key={x} x={253} y={15 + i * 12} textAnchor="middle" style={{ fontSize: 8.6, fill: '#1b5e34', fontWeight: 800 }}>
          {x}
        </text>
      ))}
      <Dim a={[92, 112]} b={[164, 112]} text="600 mm" />
      <Part name="Meter" x={51} y={20} to={[51, 35]} />
      <Part name="Clamp" x={148} y={34} to={[169, 66]} />
      <Part name="Label" x={318} y={29} to={[305, 29]} at="start" wide={50} />
      <Part name="Bond" x={96} y={180} to={[104, 153]} />
      <Part name="First branch" x={240} y={134} to={[296, 104]} wide={60} />
    </>
  ),
} satisfies Partial<Record<Kind, ReactNode>>
