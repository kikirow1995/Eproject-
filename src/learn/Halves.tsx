// A fault found by halves: what is on one cable, in a row in the order that the cable goes, opened in the middle, with what a tester says of each
// side. What has been cleared stands back, so that the next slide with less of it in doubt is seen to be the same cable.

import type { Show } from '../model/shows'
import { each, Lcd, Mark, Tag, W, Words } from './draw'

const [LEFT, RIGHT, Y] = [66, W - 66, 58]
/** The front of a socket, or the sign for a light. */
function Thing({ of, x, r, bad }: { of: 'socket' | 'light'; x: number; r: number; bad: boolean }) {
  const line = { stroke: bad ? '#fff' : 'var(--ink)', strokeWidth: r > 8 ? 1.8 : 1.3, fill: 'none', strokeLinecap: 'round' as const }
  const skin = bad ? { fill: 'var(--wrong)', stroke: 'var(--wrong)' } : {}
  return of === 'light' ? (
    <>
      <circle cx={x} cy={Y} r={r} className="sh-back" style={skin} />
      <path d={`M ${x - r * 0.62} ${Y - r * 0.62} L ${x + r * 0.62} ${Y + r * 0.62} M ${x + r * 0.62} ${Y - r * 0.62} L ${x - r * 0.62} ${Y + r * 0.62}`} {...line} />
    </>
  ) : (
    <>
      <rect x={x - r} y={Y - r} width={r * 2} height={r * 2} rx={r * 0.3} className="sh-back" style={skin} />
      <path d={`M ${x} ${Y - r * 0.5} v ${r * 0.4} M ${x - r * 0.55} ${Y + r * 0.35} h ${r * 0.36} M ${x + r * 0.55} ${Y + r * 0.35} h ${-r * 0.36}`} {...line} />
    </>
  )
}

export function Halves({ s }: { s: Extract<Show, { t: 'halve' }> }) {
  const step = (RIGHT - LEFT) / Math.max(1, s.of - 1)
  const at = (i: number) => LEFT + (i - 1) * step
  const r = Math.min(13, step / 2 - 1.6)
  const [a, b] = s.left ?? [1, s.of]
  const sides: [number, number][] = s.cut ? [[a, s.cut], [s.cut + 1, b]] : [[a, b]]
  // two readings side by side, each under its own half as near as may be
  const mid = sides.map(([p, q]) => (at(p) + at(q)) / 2)
  const under = sides.length > 1 ? [Math.max(74, Math.min(mid[0], W / 2 - 70)), Math.min(W - 74, Math.max(mid[1], W / 2 + 70))] : [Math.max(80, Math.min(W - 80, mid[0]))]
  return (
    <>
      <path d={`M 40 ${Y} H ${s.cut ? at(s.cut) + step / 2 - 3 : W - 40}`} className="sh-line" strokeWidth={3} />
      {s.cut && (
        <>
          <path d={`M ${at(s.cut) + step / 2 + 3} ${Y} H ${W - 40}`} className="sh-line" strokeWidth={3} />
          <path d={`M ${at(s.cut) + step / 2} 24 V 92`} className="sh-lit" strokeDasharray="4 5" />
          <Words x={Math.max(50, Math.min(W - 50, at(s.cut) + step / 2))} y={12} wide={90}>
            Opened here
          </Words>
        </>
      )}
      <Tag x={2} y={Y} w={40} h={34}>
        {s.ends?.[0] ?? 'Leg 1'}
      </Tag>
      <Tag x={W - 42} y={Y} w={40} h={34}>
        {s.ends?.[1] ?? 'Leg 2'}
      </Tag>
      {each(s.of, (k) => {
        const i = k + 1
        const out = i < a || i > b
        const bad = s.found === i
        return (
          <g opacity={out ? 0.34 : 1}>
            {bad && <circle cx={at(i)} cy={Y} r={r + 7} fill="var(--wrong)" opacity={0.25} />}
            <Thing of={s.what ?? 'socket'} x={at(i)} r={r} bad={bad} />
            {!s.cut || Math.abs(i - s.cut - 0.5) > 0.6 || step > 15 ? (
              <text x={at(i)} y={Y - r - 6} textAnchor="middle" className={bad ? '' : 'sh-dim'} style={{ fontSize: 9 }}>
                {i}
              </text>
            ) : null}
          </g>
        )
      })}
      {sides.map(([p, q], k) => {
        const reads = s.reads?.[k]
        const wrong = s.bad === k + 1 || (sides.length === 1 && s.bad !== undefined)
        const [from, to] = [at(p) - r, at(q) + r]
        const ink = s.bad === undefined ? 'var(--ink)' : wrong ? 'var(--wrong)' : 'var(--good)'
        return (
          <g key={k}>
            <path d={`M ${from} ${Y + r + 7} V ${Y + r + 13} H ${to} V ${Y + r + 7} M ${mid[k]} ${Y + r + 13} L ${under[k]} 108`} fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            {reads && <Lcd x={under[k] - 62} y={108} w={124} h={46} reads={reads} />}
            {s.bad !== undefined && (
              <>
                <Mark x={under[k] - (wrong ? 52 : 46)} y={174} good={!wrong} r={8} />
                <Words x={under[k] - (wrong ? 40 : 34)} y={174} wide={110} at="start">
                  {wrong ? 'It is in here' : 'Not in here'}
                </Words>
              </>
            )}
          </g>
        )
      })}
    </>
  )
}
