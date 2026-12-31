// The way that the current goes: round a ring with its ends joined at the board, and out from the supply and back, by whichever way it can. The
// figures beside them are the build's own (`sumsFor` in src/model/lessons.ts), and where there are none there is nothing said.

import type { Conductor, Show, Sums, Tone } from '../model/shows'
import { Lcd, LeadTo, Mark, Wire, Words } from './draw'

type P = [x: number, y: number]
/** A line through these, with its corners rounded. */
function run(pts: P[], r = 9): string {
  return pts.reduce((d, [x, y], i) => {
    const [a, b] = [pts[i - 1], pts[i + 1]]
    if (!a) return `M ${x} ${y}`
    if (!b) return `${d} L ${x} ${y}`
    const cut = (q: P) => {
      const len = Math.hypot(q[0] - x, q[1] - y) || 1
      const k = Math.min(r, len / 2) / len
      return `${x + (q[0] - x) * k} ${y + (q[1] - y) * k}`
    }
    return `${d} L ${cut(a)} Q ${x} ${y}, ${cut(b)}`
  }, '')
}
const ohm = (n: number | undefined) => (n === undefined ? undefined : isFinite(n) ? `${n.toFixed(2)} Ω` : 'Open')
const Break = ({ x, y }: { x: number; y: number }) => (
  <g>
    <rect x={x - 11} y={y - 7} width={22} height={14} fill="var(--panel)" />
    <path d={`M ${x - 7} ${y - 7} L ${x + 7} ${y + 7} M ${x + 7} ${y - 7} L ${x - 7} ${y + 7}`} stroke="var(--wrong)" strokeWidth={3.4} strokeLinecap="round" />
  </g>
)

// ───────────────────────── A ring ─────────────────────────

const ORDER: Conductor[] = ['line', 'neutral', 'cpc']
const LETTER: Record<Conductor, string> = { line: 'L', neutral: 'N', cpc: 'E' }
const TONE: Record<Conductor, Tone> = { line: 'brown', neutral: 'blue', cpc: 'green' }
/** Its sockets, as far round as they are: the middle one is the one with the tester on it. */
const SOCKETS: { f: number; x: number; y: number }[] = [
  { f: 1 / 6, x: 150, y: 54 },
  { f: 2 / 6, x: 240, y: 54 },
  { f: 3 / 6, x: 334, y: 100 },
  { f: 4 / 6, x: 240, y: 146 },
  { f: 5 / 6, x: 150, y: 146 },
]
/** Where one that is broken is: between the middle one and the next. */
const BROKEN = 0.58

/** What is read at a socket so far round, with the ends joined: there are two ways round, the one beside the other. */
export function atSocket(f: number, a: number, b: number, across: boolean, broken?: 'a' | 'b'): number {
  // which end each of the two conductors can still be reached from
  const from = (which: 'a' | 'b', leg: 1 | 2) => broken !== which || (leg === 1 ? f < BROKEN : f > BROKEN)
  const way = (leg: 1 | 2, other: 1 | 2) => (from('a', leg) && from('b', other) ? (leg === 1 ? f : 1 - f) * a + (other === 1 ? f : 1 - f) * b : Infinity)
  const [one, two] = across ? [way(1, 2), way(2, 1)] : [way(1, 1), way(2, 2)]
  return isFinite(one) && isFinite(two) ? (one * two) / (one + two) : Math.min(one, two)
}

export function Ring({ s, sums }: { s: Extract<Show, { t: 'ring' }>; sums?: Sums }) {
  const ends = s.step === 'ends'
  const one = s.of ?? 'line'
  // with one leg joined, what is broken is what is looked for
  const oneLeg = s.step === 'leg'
  const second: Conductor = s.step === 'cpc' || (oneLeg && s.broken === 'cpc') ? 'cpc' : 'neutral'
  const used: Conductor[] = ends ? [one] : ['line', second]
  const y = (c: Conductor, leg: 1 | 2) => (leg === 1 ? 40 : 160) + (leg === 1 ? 14 : -14) * ORDER.indexOf(c)
  const x = (c: Conductor) => 348 - 14 * ORDER.indexOf(c)
  const half = (c: Conductor, leg: 1 | 2): P[] => (leg === 1 ? [[70, y(c, 1)], [x(c), y(c, 1)], [x(c), 100]] : [[70, y(c, 2)], [x(c), y(c, 2)], [x(c), 100]])
  const whole = (c: Conductor): P[] => [...half(c, 1).slice(0, 2), ...half(c, 2).slice(0, 2).reverse()]
  const R = { line: sums?.r1, neutral: sums?.rn, cpc: sums?.r2 }
  const [a, b] = [R.line, R[second]]
  const hurt = s.broken && used.includes(s.broken) ? (s.broken === 'line' ? 'a' : 'b') : undefined
  const read = (f: number) => (a === undefined || b === undefined ? undefined : oneLeg ? (hurt && f > BROKEN ? Infinity : f * (a + b)) : atSocket(f, a, b, s.step !== 'straight', hurt))
  const says = ends ? (s.broken === one ? 'Open' : ohm(R[one])) : ohm(read(0.5))
  // both ways round at once, unless one of them is broken
  const ways: [Conductor, 1 | 2][][] = oneLeg ? [[['line', 1], [second, 1]]] : s.step === 'straight' ? [[['line', 1], [second, 1]], [['line', 2], [second, 2]]] : [[['line', 1], [second, 2]], [['line', 2], [second, 1]]]
  const live = ways.filter((w) => !w.some(([c, leg]) => c === s.broken && leg === 2))
  // which end is joined to which
  const joins: [Conductor, 1 | 2, Conductor, 1 | 2][] = ends ? [] : oneLeg ? [['line', 1, second, 1]] : s.step === 'straight' ? [['line', 1, second, 1], ['line', 2, second, 2]] : [['line', 1, second, 2], [second, 1, 'line', 2]]
  return (
    <>
      <rect x={4} y={6} width={94} height={188} rx={12} className="sh-body" />
      <text x={12} y={23} style={{ fontSize: 11 }}>
        Leg 1
      </text>
      <text x={12} y={186} style={{ fontSize: 11 }}>
        Leg 2
      </text>
      {ORDER.map((c) => (
        <Wire key={c} d={run(whole(c))} tone={TONE[c]} dim={!used.includes(c)} />
      ))}
      {ends && s.broken !== one && <path d={run(whole(one))} className="sh-flow" />}
      {!ends &&
        live.flat().map(([c, leg], i) => {
          const d = half(c, leg)
          return <path key={i} d={run(c === 'line' ? [...d].reverse() : d)} className="sh-flow" />
        })}
      {joins.map(([c, leg, d, to], i) => {
        const [y0, y1] = [y(c, leg), y(d, to)]
        const out = oneLeg || s.step === 'straight' ? 46 : i ? 44 : 24
        const path = `M 70 ${y0} C ${out} ${y0}, ${out} ${y1}, 70 ${y1}`
        return (
          <g key={i}>
            <path d={path} className="sh-case" strokeWidth={6} />
            <path d={path} className="sh-wire" stroke="var(--lit)" strokeWidth={4} />
          </g>
        )
      })}
      {ends && (
        <>
          <LeadTo d={`M 128 92 C 40 92, 14 ${y(one, 1)}, 62 ${y(one, 1)}`} tone="red" />
          <LeadTo d={`M 128 108 C 40 108, 14 ${y(one, 2)}, 62 ${y(one, 2)}`} tone="black" />
        </>
      )}
      {ORDER.flatMap((c) =>
        ([1, 2] as const).map((leg) => (
          <g key={`${c}${leg}`} opacity={used.includes(c) ? 1 : 0.35}>
            <circle cx={70} cy={y(c, leg)} r={6.6} className="sh-brass" />
            <text x={70} y={y(c, leg) + 3.2} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 9 }}>
              {LETTER[c]}
            </text>
          </g>
        )),
      )}
      {s.broken && <Break x={290} y={y(s.broken, 2)} />}
      {SOCKETS.map(({ f, x: sx, y: sy }) => {
        const now = ends ? undefined : read(f)
        const here = !ends && f === 0.5
        return (
          <g key={f}>
            <rect x={sx - 21} y={sy - 21} width={42} height={42} rx={7} className={`sh-tag ${here ? 'on' : ''}`} />
            {now !== undefined && !here ? (
              <text x={sx} y={sy + 4.4} textAnchor="middle" className="sh-num" style={{ fontSize: 13 }}>
                {isFinite(now) ? now.toFixed(2) : 'Open'}
              </text>
            ) : (
              <path d={`M ${sx} ${sy - 10} v 8 M ${sx - 9} ${sy + 7} h 7 M ${sx + 2} ${sy + 7} h 7`} className="sh-line" strokeWidth={3} />
            )}
          </g>
        )
      })}
      {!ends && (
        <>
          <LeadTo d="M 256 94 C 280 94, 290 95, 312 95" tone="red" />
          <LeadTo d="M 256 108 C 280 108, 290 107, 312 107" tone={second === 'cpc' ? 'green' : 'black'} />
        </>
      )}
      <rect x={128} y={79} width={130} height={43} rx={9} className="sh-body" />
      <Lcd x={133} y={84} w={120} h={33} reads={says} good={(hurt && !oneLeg) || (ends && s.broken === one) ? false : undefined} />
      {s.step === 'straight' && <Mark x={26} y={100} good={false} r={11} />}
    </>
  )
}

// ───────────────────────── Out from the supply, and back ─────────────────────────

const LINE = 44
const NEUTRAL = 98
const EARTH = 150
/** The winding of the supply, where the earth is joined on, the board, and the far end. */
const [WIND, MET, BOARD, FAR] = [22, 116, 178, 322]

const Rod = ({ x }: { x: number }) => <path d={`M ${x} 172 v 10 M ${x - 9} 182 h 18 M ${x - 6} 186 h 12 M ${x - 3} 190 h 6`} className="sh-line" />

export function PathOf({ s, sums }: { s: Extract<Show, { t: 'path' }>; sums?: Sums }) {
  const kind = sums?.supply ?? 'TN-C-S'
  const tt = kind === 'TT'
  const tns = kind === 'TN-S'
  const dead = s.of === 'r1r2'
  const tested = s.of === 'loop' || dead
  const [far, turn] = tested ? [306, 326] : [FAR, 344]
  // the way back from the earth of the board to the star point, as the supply is
  const home: P[] = tt ? [[MET, EARTH], [MET, 184], [WIND, 184], [WIND, NEUTRAL]] : tns ? [[MET, EARTH], [WIND + 14, EARTH], [WIND + 14, NEUTRAL], [WIND, NEUTRAL]] : [[MET, EARTH], [MET, NEUTRAL], [WIND, NEUTRAL]]
  const out: P[] = [[WIND, LINE], [far, LINE]]
  const flows: P[][] = (() => {
    if (s.of === 'neutral') return s.broken === 'neutral' || s.broken === 'pen' ? [] : [[...out, [FAR, NEUTRAL], [WIND, NEUTRAL], [WIND, LINE]]]
    if (dead) return s.broken === 'cpc' ? [] : [[[turn, 100], [turn, LINE], [BOARD + 20, LINE], [BOARD + 20, EARTH], [turn, EARTH], [turn, 100]]]
    if (s.of === 'rcd') return [[...out, [FAR, NEUTRAL], [WIND, NEUTRAL], [WIND, LINE]], [[FAR, LINE], [turn, LINE], [turn, EARTH], ...home]]
    return s.broken === 'cpc' || (s.broken === 'pen' && !tt && !tns) ? [] : [[...out, [turn, LINE], [turn, EARTH], ...home, [WIND, LINE]]]
  })()
  // what has the full voltage on it that should have none
  const alive: P[] | undefined = s.of === 'neutral' && s.broken === 'neutral' ? [[FAR, NEUTRAL], [262, NEUTRAL]] : s.broken === 'pen' && !tt && !tns ? [[turn, EARTH], [MET, EARTH], [MET, NEUTRAL], [FAR, NEUTRAL]] : s.of === 'fault' && s.broken === 'cpc' ? [[turn, LINE], [turn, EARTH], [262, EARTH]] : undefined
  const caseLive = (s.broken === 'pen' && !tt && !tns) || (s.of === 'fault' && s.broken === 'cpc')
  return (
    <>
      <g opacity={dead ? 0.3 : 1}>
        <Words x={WIND + 2} y={16} wide={60} at="start" cls="sh-dim" size={10.5}>
          Supply
        </Words>
        <Wire d={`M ${WIND} ${LINE} H ${BOARD - 14}`} tone="brown" />
        <Wire d={`M ${WIND} ${NEUTRAL} H ${BOARD}`} tone="blue" />
        {tns && <Wire d={run([[WIND, NEUTRAL], [WIND + 14, NEUTRAL], [WIND + 14, EARTH], [MET, EARTH]])} tone="green" />}
        {!tns && !tt && <Wire d={`M ${MET} ${NEUTRAL} V ${EARTH}`} tone="green" />}
        {tt && (
          <>
            <Wire d={`M ${MET} ${EARTH} V 172`} tone="green" />
            <path d={`M ${MET} 184 H ${WIND}`} className="sh-faint" strokeDasharray="4 5" />
            <Rod x={MET} />
          </>
        )}
        <path d={`M ${WIND} ${NEUTRAL} V 172`} className="sh-line" />
        <Rod x={WIND} />
        {/* the winding */}
        <path d={`M ${WIND} ${LINE} ${'q 11 6.75 0 13.5 '.repeat(4)}`} fill="none" stroke="var(--case)" strokeWidth={6.4} />
        <path d={`M ${WIND} ${LINE} ${'q 11 6.75 0 13.5 '.repeat(4)}`} fill="none" stroke="var(--brass)" strokeWidth={4} />
        <rect x={74} y={LINE - 8} width={28} height={16} rx={4} className="sh-back" />
        <path d={`M 78 ${LINE} H 98`} className="sh-line" />
        <Wire d={`M ${MET} ${EARTH} H ${BOARD}`} tone="green" />
      </g>
      <rect x={BOARD - 32} y={20} width={64} height={156} rx={10} className="sh-body" />
      <Words x={BOARD} y={13} wide={80} cls="sh-dim" size={10.5}>
        Board
      </Words>
      <Wire d={`M ${BOARD - 14} ${LINE} H ${BOARD + 14}`} tone="brown" dim={dead} />
      <Wire d={`M ${BOARD - 32} ${NEUTRAL} H ${far}`} tone="blue" dim={dead} />
      <Wire d={`M ${BOARD - 32} ${EARTH} H ${far}`} tone="green" />
      <Wire d={`M ${BOARD + 14} ${LINE} H ${far}`} tone="brown" />
      {/* the breaker: open, where the circuit is dead */}
      <rect x={BOARD - 15} y={LINE - 14} width={30} height={28} rx={5} className="sh-back" />
      <path d={dead ? `M ${BOARD - 9} ${LINE} L ${BOARD + 6} ${LINE - 9} M ${BOARD + 9} ${LINE} h 1` : `M ${BOARD - 9} ${LINE} H ${BOARD + 9}`} className="sh-line" strokeWidth={2.6} />
      {!tested && (
        <>
          <rect x={292} y={24} width={62} height={146} rx={8} fill="none" stroke={caseLive ? 'var(--wrong)' : '#b8c0cb'} strokeWidth={5} />
          <Words x={FAR} y={13} wide={80} cls="sh-dim" size={10.5}>
            Metal case
          </Words>
          <Wire d={`M 292 ${LINE} H ${FAR}`} tone="brown" />
          <Wire d={`M 292 ${NEUTRAL} H ${FAR}`} tone="blue" />
          <Wire d={`M 292 ${EARTH} H ${FAR}`} tone="green" />
          <rect x={FAR - 9} y={LINE + 4} width={18} height={NEUTRAL - LINE - 8} rx={4} className="sh-back" />
          <path d={`M ${FAR} ${LINE + 10} l 5 5 l -10 7 l 10 7 l -10 7 l 5 5`} className="sh-line" />
          <circle cx={FAR} cy={EARTH} r={5} className="sh-brass" />
          <path d={`M ${FAR} ${EARTH} H 352`} stroke="#b8c0cb" strokeWidth={4} />
        </>
      )}
      {s.of === 'rcd' && <ellipse cx={BOARD + 24} cy={(LINE + NEUTRAL) / 2} rx={9} ry={41} fill="none" stroke="var(--lit)" strokeWidth={4} />}
      {alive && <path d={run(alive)} fill="none" stroke="var(--wrong)" strokeWidth={12} strokeLinecap="round" opacity={0.34} />}
      {flows.map((f, i) => (
        <g key={i}>
          <path d={run(f)} className="sh-flow halo" style={i ? { strokeWidth: 5 } : undefined} />
          <path d={run(f)} className="sh-flow" style={i ? { strokeDasharray: '1.5 20.5' } : undefined} />
        </g>
      ))}
      {dead && (
        <>
          <path d={`M ${BOARD + 20} ${LINE} V ${EARTH}`} className="sh-case" strokeWidth={6} />
          <path d={`M ${BOARD + 20} ${LINE} V ${EARTH}`} className="sh-wire" stroke="var(--lit)" strokeWidth={4} />
          <path d={`M ${BOARD + 20} ${LINE} V ${EARTH}`} className="sh-flow" />
          <Words x={BOARD - 8} y={76} wide={46} size={9.5}>
            link
          </Words>
        </>
      )}
      {tested && <Far s={s} sums={sums} dead={dead} />}
      {(s.of === 'fault' || s.of === 'rcd') && <path d={`M ${FAR + 14} ${LINE - 12} L ${FAR + 23} ${LINE - 2} L ${FAR + 14} ${LINE + 1} L ${FAR + 24} ${LINE + 12}`} fill="none" stroke={s.of === 'fault' ? 'var(--wrong)' : 'var(--lit)'} strokeWidth={3.4} strokeLinejoin="round" />}
      {s.broken === 'neutral' && <Break x={250} y={NEUTRAL} />}
      {s.broken === 'cpc' && <Break x={250} y={EARTH} />}
      {s.broken === 'pen' && <Break x={70} y={NEUTRAL} />}
      {caseLive && (
        <text x={356} y={188} textAnchor="end" style={{ fontSize: 12, fill: 'var(--bad)' }}>
          The case is live
        </text>
      )}
      {!dead && (
        <text x={70} y={s.of === 'loop' ? 124 : 74} textAnchor="middle" className="sh-dim" style={{ fontSize: 11 }}>
          {kind}
        </text>
      )}
      {s.of === 'loop' && <Fig x={70} y={72} name="Ze" n={sums?.ze} />}
      {(s.of === 'loop' || dead) && (
        <>
          <Fig x={254} y={26} name="R1" n={sums?.far1} />
          <Fig x={254} y={171} name="R2" n={sums?.far2} />
        </>
      )}
      {s.of === 'rcd' && (
        <>
          <Fig x={251} y={29} name="out" text="10.00 A" size={10.5} />
          <Fig x={251} y={115} name="back" text="9.97 A" size={10.5} />
          <Fig x={251} y={168} name="earth" text="30 mA" size={10.5} />
          <Words x={BOARD} y={124} wide={60}>
            RCD
          </Words>
        </>
      )}
    </>
  )
}

/** The tester at the far end of a circuit, on line and earth, with the neutral too where it is live. */
function Far({ s, sums, dead }: { s: Extract<Show, { t: 'path' }>; sums?: Sums; dead: boolean }) {
  const read = dead ? (sums?.far1 !== undefined && sums.far2 !== undefined ? sums.far1 + sums.far2 : undefined) : sums?.zs
  return (
    <>
      <LeadTo d={`M 326 72 V 58 Q 326 ${LINE} 306 ${LINE}`} tone="red" />
      {!dead && <LeadTo d={`M 290 ${NEUTRAL} H 306`} tone="black" />}
      <LeadTo d={`M 326 126 V 138 Q 326 ${EARTH} 306 ${EARTH}`} tone="green" />
      <rect x={284} y={70} width={74} height={58} rx={9} className="sh-body" />
      <Lcd x={289} y={76} w={64} h={34} reads={s.broken ? 'Open' : ohm(read)} />
      <text x={321} y={122.5} textAnchor="middle" className="sh-dim" style={{ fontSize: 10 }}>
        {dead ? 'R1+R2' : 'Zs'}
      </text>
    </>
  )
}

/** A figure with its name, on the part that it is of. */
const Fig = ({ x, y, name, n, text, size = 11.5 }: { x: number; y: number; name: string; n?: number; text?: string; size?: number }) => (
  <text x={x} y={y + 4} textAnchor="middle" style={{ fontSize: size }}>
    {name}
    {(text ?? n) !== undefined && (
      <tspan className="sh-num" dx={5}>
        {text ?? ohm(n)}
      </tspan>
    )}
  </text>
)
