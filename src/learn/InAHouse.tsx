// The cutaways of work in a house: a downlight in its ceiling, a fan through a wall, and a socket on the outside of one. Each has its name and
// the names of its parts in src/model/shows.ts, as the rest of them have.

import type { ReactNode } from 'react'
import type { Cutaway as Kind } from '../model/shows'
import { Wire, each } from './draw'
import { Dim, METAL, Part } from './part'

const [WOOD, WOOL, BRICK, BLOCK] = ['#c79a5f', '#e8cf7a', '#b4603f', '#a9adb3']
/** An outside wall from the side, with the room on the left of it and the garden on the right: block, insulation, and brick. */
const Wall = () => (
  <>
    <rect x={150} y={8} width={26} height={184} fill={BLOCK} stroke="rgba(0,0,0,.4)" />
    <rect x={176} y={8} width={14} height={184} fill={WOOL} opacity={0.8} />
    <rect x={190} y={8} width={26} height={184} fill={BRICK} stroke="rgba(0,0,0,.4)" />
    {each(12, (i) => (
      <path d={`M 190 ${22 + i * 14} H 216`} stroke="rgba(255,255,255,.4)" />
    ))}
    {each(4, (i) => (
      <path d={`M 150 ${44 + i * 38} H 176`} stroke="rgba(0,0,0,.25)" />
    ))}
  </>
)

export const IN_A_HOUSE = {
  downlight: (
    <>
      <path d="M 154 158 L 122 200 H 238 L 206 158 Z" fill="#ffdf80" opacity={0.3} />
      <rect x={0} y={20} width={360} height={9} fill="#b98a52" stroke="rgba(0,0,0,.4)" />
      {[
        [70, 110],
        [252, 290],
      ].map(([a, b]) => (
        <g key={a}>
          <rect x={a} y={100} width={b - a} height={36} rx={5} fill={WOOL} opacity={0.75} />
          <path d={`M ${a + 4} 112 q 5 -8 10 0 t 10 0 t 10 0 M ${a + 4} 126 q 5 -8 10 0 t 10 0 t 10 0`} stroke="rgba(110,80,10,.5)" fill="none" />
        </g>
      ))}
      {[32, 290].map((x) => (
        <g key={x}>
          <rect x={x} y={29} width={38} height={107} fill={WOOD} stroke="rgba(0,0,0,.45)" strokeWidth={1.4} />
          <circle cx={x + 19} cy={82} r={7} fill="var(--panel)" stroke="rgba(0,0,0,.5)" />
        </g>
      ))}
      <Wire d="M 236 80 C 214 54, 130 54, 84 78 C 72 82, 66 82, 0 82" tone="grey" />
      <Wire d="M 272 82 H 360" tone="grey" />
      <Wire d="M 206 104 C 222 104, 216 88, 238 88" tone="black" thick={3} />
      <rect x={234} y={72} width={40} height={22} rx={4} className="sh-body" strokeWidth={1.8} />
      <rect x={0} y={136} width={148} height={14} fill="#e6e1d6" stroke="rgba(0,0,0,.4)" />
      <rect x={212} y={136} width={148} height={14} fill="#e6e1d6" stroke="rgba(0,0,0,.4)" />
      <path d="M 156 118 L 124 133 M 204 118 L 236 133" stroke="var(--edge)" strokeWidth={5} strokeLinecap="round" />
      <path d="M 156 118 L 124 133 M 204 118 L 236 133" stroke={METAL} strokeWidth={3} strokeLinecap="round" />
      <path d="M 154 152 V 90 Q 154 84 160 84 H 200 Q 206 84 206 90 V 152 Z" fill={METAL} stroke="var(--edge)" strokeWidth={1.6} />
      <rect x={140} y={150} width={80} height={7} rx={3.5} fill="#f5f7fa" stroke="var(--edge)" strokeWidth={1.4} />
      <Dim a={[110, 112]} b={[154, 112]} text="" />
      <Part name="Joist" x={51} y={52} />
      <Part name="Ceiling" x={36} y={172} to={[36, 150]} />
      <Part name="Clips" x={94} y={172} to={[128, 134]} />
      <Part name="Fitting" x={180} y={120} />
      <Part name="Connection box" x={236} y={46} to={[254, 72]} wide={100} />
      <Part name="Insulation" x={290} y={172} to={[270, 130]} />
      <Part name="Gap" x={132} y={97} />
    </>
  ),
  'setting-out': (
    <>
      <rect x={20} y={28} width={320} height={160} className="sh-back" strokeWidth={2.4} />
      {each(11, (i) => (
        <path d={`M ${46 + i * 26.7} 29 V 187`} stroke={WOOD} strokeWidth={4} opacity={0.55} />
      ))}
      <rect x={21} y={29} width={318} height={39} fill="#6f9488" opacity={0.55} />
      {[68, 148].flatMap((y) =>
        [60, 140, 220, 300].map((x) => (
          <g key={`${x} ${y}`}>
            <circle cx={x} cy={y} r={17} fill="#ffcf4d" opacity={0.4} />
            <circle cx={x} cy={y} r={8} fill="#ffe28a" stroke="var(--ink)" strokeWidth={1.4} />
          </g>
        )),
      )}
      <path d="M 20 20 H 340 M 20 16 v 8 M 60 16 v 8 M 140 16 v 8 M 220 16 v 8 M 300 16 v 8 M 340 16 v 8" className="sh-line" strokeWidth={1.2} />
      <Part name="Half" x={40} y={8} />
      <Part name="Whole" x={100} y={8} />
      <Part name="Whole" x={180} y={8} />
      <Part name="Whole" x={260} y={8} />
      <Part name="Half" x={320} y={8} />
      <Part name="Worktop" x={180} y={48} />
      <Part name="Joists" x={180} y={108} to={[153, 116]} />
    </>
  ),
  duct: (
    <>
      <Wall />
      <path d="M 0 190 H 150" className="sh-line" strokeWidth={2.4} />
      <path d="M 216 190 H 360" stroke="#4f9d4a" strokeWidth={4} />
      <rect x={16} y={26} width={11} height={152} fill={WOOD} stroke="rgba(0,0,0,.45)" />
      <path d="M 149 52 L 217 60 V 92 L 149 84 Z" fill="var(--panel)" stroke={METAL} strokeWidth={2.6} />
      <rect x={122} y={42} width={28} height={52} rx={5} className="sh-body" strokeWidth={1.8} />
      {each(5, (i) => (
        <path d={`M 128 ${52 + i * 8} H 138`} className="sh-line" strokeWidth={1.4} />
      ))}
      <rect x={216} y={54} width={9} height={44} rx={2} className="sh-back" strokeWidth={1.4} />
      {each(3, (i) => (
        <path d={`M 225 ${62 + i * 12} l 9 9`} className="sh-line" strokeWidth={2} />
      ))}
      <path d="M 32 184 C 110 184, 96 120, 112 76" className="sh-lit" strokeDasharray="6 5" />
      <path d="M 104 80 L 113 74 L 117 84" className="sh-lit" />
      <path d="M 240 78 H 270 M 263 72 L 270 78 L 263 84" className="sh-lit" />
      <Part name="Gap under the door" x={62} y={116} to={[24, 183]} wide={60} />
      <Part name="Fan" x={100} y={30} to={[124, 48]} />
      <Part name="Duct" x={262} y={24} to={[200, 68]} />
      <Part name="Fall to the outside" x={292} y={132} to={[206, 92]} wide={70} />
      <Part name="Flaps" x={300} y={52} to={[234, 66]} />
    </>
  ),
  'outside-socket': (
    <>
      <Wall />
      <path d="M 0 190 H 150" className="sh-line" strokeWidth={2.4} />
      <path d="M 216 190 H 360" stroke="#4f9d4a" strokeWidth={4} />
      <path d="M 158 82 L 217 98 V 110 L 158 94 Z" fill="var(--panel)" stroke="rgba(0,0,0,.45)" />
      <Wire d="M 162 84 V 8" tone="grey" />
      <Wire d="M 158 88 L 228 107" tone="grey" />
      <rect x={150} y={70} width={14} height={36} fill="var(--panel)" stroke="var(--edge)" />
      <rect x={143} y={64} width={7} height={48} rx={2} className="sh-body" strokeWidth={1.8} />
      <path d="M 217 94 h 7 v 19 h -7 Z" fill="#dfe5ea" stroke="var(--edge)" />
      <rect x={223} y={74} width={26} height={62} rx={4} className="sh-body" strokeWidth={1.8} />
      <path d="M 249 72 H 270 Q 280 72 280 82 V 136 H 249" className="sh-back" strokeWidth={1.8} />
      <rect x={249} y={92} width={17} height={22} rx={3} fill="var(--case)" stroke="var(--edge)" strokeWidth={1.4} />
      <Wire d="M 260 114 C 262 150, 292 134, 300 186" tone="black" thick={4} />
      <Part name="Socket inside" x={78} y={56} to={[142, 82]} wide={60} />
      <Part name="Hole" x={96} y={150} to={[176, 96]} />
      <Part name="Seal" x={262} y={160} to={[221, 112]} />
      <Part name="Socket outside" x={286} y={36} to={[240, 74]} wide={96} />
      <Part name="Lid" x={318} y={78} to={[281, 92]} />
    </>
  ),
} satisfies Partial<Record<Kind, ReactNode>>
