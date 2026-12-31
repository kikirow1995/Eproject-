// What the three lines of a supply carry, side by side, and what the neutral has to bring back. Nobody types that last one: it is worked out from
// the other three, for loads that take their current evenly.

import { neutralOf, type Show } from '../model/shows'
import { ink } from './draw'

const LINES = [
  ['L1', 'brown'],
  ['L2', 'black'],
  ['L3', 'grey'],
] as const
const [BASE, TALL] = [158, 116]

function Bar({ x, name, amps, tall, fill }: { x: number; name: string; amps: number; tall: number; fill: string }) {
  return (
    <>
      <rect x={x} y={BASE - tall} width={50} height={tall} rx={2} fill={fill} stroke="var(--edge)" />
      {/* in a tall one it is inside, clear of the line that the fuse is on */}
      <text x={x + 25} y={BASE - tall + (tall > 30 ? 20 : -7)} textAnchor="middle" className={tall > 30 ? 'sh-num sh-white' : 'sh-num'} style={{ fontSize: 14 }}>
        {Math.round(amps)} A
      </text>
      <text x={x + 25} y={BASE + 19} textAnchor="middle" style={{ fontSize: 13, fontWeight: 600 }}>
        {name}
      </text>
    </>
  )
}

export function Phases({ s }: { s: Extract<Show, { t: 'phases' }> }) {
  const [back, most] = [neutralOf(s.amps), Math.max(...s.amps, s.fuse ?? 0, 1)]
  const up = (amps: number) => (amps / most) * TALL
  return (
    <>
      <path d={`M 12 ${BASE} H 236 M 262 ${BASE} H 348`} className="sh-line" strokeWidth={1.6} />
      {LINES.map(([name, tone], i) => (
        <Bar key={name} x={24 + i * 74} name={name} amps={s.amps[i]} tall={up(s.amps[i])} fill={ink(tone)} />
      ))}
      <Bar x={280} name="Neutral" amps={back} tall={up(back)} fill={ink('blue')} />
      {s.fuse && (
        <>
          <path d={`M 12 ${BASE - up(s.fuse)} H 236`} stroke="var(--wrong)" strokeWidth={2.2} strokeDasharray="6 4" />
          <text x={242} y={BASE - up(s.fuse) + 4} className="sh-dim" style={{ fontSize: 11 }}>
            Fuse, {s.fuse} A
          </text>
        </>
      )}
    </>
  )
}
