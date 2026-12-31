// What live tests are about: where a reading is against the most that it may be, the end of a building where the supply comes in, which way three
// phases turn, what each type of RCD can see, and the arcs that an AFDD is there for. What may be asked for of each is in src/model/shows.ts.

import { useId } from 'react'
import { type RcdType, type Show, TURNS, WAVES } from '../model/shows'
import { ink, Lcd, LeadTo, Mark, Probe, Tag, W, Wire, Words, each } from './draw'
import './live.css'

type Of<T extends Show['t']> = Extract<Show, { t: T }>

// ───────────────────────── A reading, and the most that it may be ─────────────────────────

/** The number in "1.75 Ω". One that is still in braces has not been looked up, and there is no saying where it goes. */
const value = (at: string): number | undefined => {
  const m = at.startsWith('{') ? null : /\d[\d,]*(\.\d+)?/.exec(at)
  return m ? Number(m[0].replace(/,/g, '')) : undefined
}
const [BAR, THICK] = [112, 24]
/** What is written over the line, moved to each side until no two of them are in the same place. Where there is no room for that, every second one goes up. */
function apart<T extends { x: number; w: number }>(all: T[]): (T & { y: number })[] {
  const at = all.map((q) => q.x)
  const hold = (i: number) => Math.max(all[i].w / 2 + 3, Math.min(W - all[i].w / 2 - 3, at[i]))
  const over = (i: number) => (all[i - 1].w + all[i].w) / 2 - (at[i] - at[i - 1])
  for (let turn = 0; turn < 60; turn++)
    for (let i = 0; i < all.length; i++) {
      at[i] = hold(i)
      if (!i || over(i) <= 0) continue
      const by = over(i) / 2
      at[i - 1] -= by
      at[i] += by
      at[i - 1] = hold(i - 1)
      at[i] = hold(i)
    }
  const fits = all.every((_, i) => !i || over(i) < 1)
  return all.map((q, i) => ({ ...q, x: fits ? at[i] : hold(i), y: fits || i % 2 === 0 ? 72 : 27 }))
}

export function Scale({ s }: { s: Of<'scale'> }) {
  const marks = s.marks.flatMap((m) => {
    const n = value(m.at)
    return n === undefined ? [] : [{ ...m, n }]
  })
  const [least, most] = [s.least, s.most].map((m) => (m ? value(m.at) : undefined))
  const end = Math.max(...marks.map((m) => m.n), most ?? 0, least ?? 0, 0.0001) * 1.16
  const X = (n: number) => 12 + ((W - 24) * n) / end
  const labels = apart([...marks].sort((a, b) => a.n - b.n).map((m) => ({ m, x: X(m.n), w: Math.max(m.at.length * 9.4, m.name.length * 6.4) + 10 })))
  const limits = [least !== undefined && s.least ? { ...s.least, n: least } : undefined, most !== undefined && s.most ? { ...s.most, n: most } : undefined].filter((q) => q !== undefined)
  const [from, to] = [X(least ?? 0), most === undefined ? W - 12 : X(most)]
  const clip = useId()
  return (
    <>
      <clipPath id={clip}>
        <rect x={12} y={BAR} width={W - 24} height={THICK} rx={6} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect x={12} y={BAR} width={W - 24} height={THICK} fill="var(--wrong)" opacity={0.3} />
        <rect x={from} y={BAR} width={Math.max(0, to - from)} height={THICK} fill="var(--back)" />
        <rect x={from} y={BAR} width={Math.max(0, to - from)} height={THICK} fill="var(--good)" opacity={0.42} />
      </g>
      <rect x={12} y={BAR} width={W - 24} height={THICK} rx={6} fill="none" stroke="var(--edge)" strokeWidth={1.6} />
      <text x={13} y={BAR + THICK + 15} className="sh-dim sh-num" style={{ fontSize: 11 }}>
        0
      </text>
      {limits.map((q) => {
        const w = Math.max(q.at.length * 9.4, q.name.length * 6.3)
        const x = Math.max(w / 2 + 24, Math.min(W - w / 2 - 4, X(q.n)))
        return (
          <g key={q.name}>
            <path d={`M ${X(q.n)} ${BAR - 8} V ${BAR + THICK + 10}`} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />
            <text x={x} y={BAR + THICK + 27} textAnchor="middle" className="sh-num" style={{ fontSize: 15 }}>
              {q.at}
            </text>
            <text x={x} y={BAR + THICK + 43} textAnchor="middle" style={{ fontSize: 11.5 }}>
              {q.name}
            </text>
          </g>
        )
      })}
      {labels.map(({ m, x, y }) => (
        <g key={m.name}>
          <path d={`M ${X(m.n)} ${BAR + THICK / 2} V ${BAR - 10} L ${x} ${y + 19} V ${y + 8}`} className="sh-lit" strokeWidth={2} strokeLinejoin="round" />
          {m.good === undefined ? <circle cx={X(m.n)} cy={BAR + THICK / 2} r={6.5} fill="var(--lit)" stroke="var(--ink)" strokeWidth={1.4} /> : <Mark x={X(m.n)} y={BAR + THICK / 2} good={m.good} r={9.5} />}
          <text x={x} y={y - 12} textAnchor="middle" className="sh-num" style={{ fontSize: 15 }}>
            {m.at}
          </text>
          <text x={x} y={y + 2} textAnchor="middle" style={{ fontSize: 11.5 }}>
            {m.name}
          </text>
        </g>
      ))}
    </>
  )
}

// ───────────────────────── Where the supply comes in ─────────────────────────

/** A clip that bites on to the end of a wire, or on to a bar, with its lead going off to the side. */
const Clip = ({ x, y }: { x: number; y: number }) => (
  <g className="sh-clip">
    <path d={`M ${x} ${y - 7} L ${x - 24} ${y - 3} L ${x - 24} ${y + 5} L ${x} ${y + 7} L ${x - 6} ${y} Z`} fill={ink('green')} stroke="var(--case)" strokeWidth={1.6} strokeLinejoin="round" />
  </g>
)

/** The main switch, off, with the tails that come in to it still live, and the supplier's earth off its bar or on it. */
export function Origin({ s }: { s: Of<'origin'> }) {
  const off = s.earth === 'off'
  const [ex, ey] = off ? [266, 86] : [276, 141]
  return (
    <>
      <Tag x={112} y={14} w={104} h={24}>
        From the meter
      </Tag>
      <Tag x={220} y={14} w={86} h={24}>
        Supply earth
      </Tag>
      <Tag x={310} y={14} w={48} h={24}>
        Pipes
      </Tag>
      {/* the earths, and the bar that they are all on */}
      <Wire d="M 322 26 V 142" tone="green" />
      <Wire d="M 340 26 V 142" tone="green" />
      <Wire d={off ? `M 260 26 C 260 50, 266 56, 266 74` : 'M 260 26 C 260 70, 276 90, 276 142'} tone="green" thick={6} />
      {off && <path d="M 266 74 V 92" stroke="#c88a4a" strokeWidth={5} strokeLinecap="round" />}
      <rect x={256} y={132} width={98} height={18} rx={4} className="sh-brass" />
      {[276, 299, 322, 340].map((x) => (
        <circle key={x} cx={x} cy={141} r={3.6} fill="var(--brass-ink)" opacity={0.6} />
      ))}
      {off && <circle cx={276} cy={141} r={8.5} fill="none" stroke="var(--lit)" strokeWidth={2.4} strokeDasharray="3.4 3" />}
      <text x={305} y={166} textAnchor="middle" className="sh-dim" style={{ fontSize: 10.5 }}>
        Main earth bar
      </text>
      {/* the main switch */}
      <rect x={134} y={62} width={76} height={106} rx={7} className="sh-body" />
      <rect x={142} y={66} width={60} height={26} rx={6} fill="var(--wrong)" opacity={0.28} />
      <Wire d="M 156 26 V 74" tone="brown" thick={6} />
      <Wire d="M 188 26 V 74" tone="blue" thick={6} />
      <text x={172} y={50} textAnchor="middle" style={{ fontSize: 11.5, fontWeight: 800, fill: 'var(--bad)' }}>
        live
      </text>
      {(['L', 'N'] as const).map((t, i) => (
        <g key={t}>
          <rect x={146 + i * 32} y={70} width={20} height={18} rx={4} className="sh-brass" />
          <text x={156 + i * 32} y={83} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 11 }}>
            {t}
          </text>
        </g>
      ))}
      <rect x={157} y={102} width={30} height={40} rx={3} fill="var(--edge)" />
      <rect x={157} y={121} width={30} height={21} rx={3} fill="var(--w-red)" />
      <rect x={157} y={102} width={30} height={18} rx={2} fill="var(--good)" />
      <text x={172} y={114.6} textAnchor="middle" className="sh-white" style={{ fontSize: 10, fontWeight: 800 }}>
        Off
      </text>
      <text x={172} y={158} textAnchor="middle" className="sh-dim" style={{ fontSize: 10.5 }}>
        Main switch
      </text>
      {/* the tester, its leads kept off the front of the switch */}
      <LeadTo d="M 100 74 C 112 74, 108 50, 122 54" tone="red" />
      <LeadTo d="M 70 162 C 70 200, 232 200, 230 130 C 229 96, 236 70, 222 56" tone="black" />
      <LeadTo d={off ? 'M 44 162 C 44 214, 246 204, 240 132 C 238 104, 236 90, 246 87' : 'M 44 162 C 44 212, 240 204, 238 160 C 237 146, 244 142, 254 142'} tone="green" />
      <Probe x={150} y={80} lean={-28} up={26} tone="red" />
      <Probe x={194} y={80} lean={28} up={26} tone="black" />
      <Clip x={ex} y={ey} />
      <rect x={4} y={44} width={98} height={120} rx={12} className="sh-body" />
      <Lcd x={11} y={52} w={84} h={52} head={s.dial === 'pfc' ? 'Fault current' : 'Loop'} reads={s.reads} good={s.good} />
      <circle cx={53} cy={133} r={18} className="sh-back" />
      <rect x={49} y={118} width={8} height={30} rx={4} fill="var(--edge)" transform={`rotate(${s.dial === 'pfc' ? 40 : -20} 53 133)`} />
      <path d="M 53 121 V 127" stroke="var(--lit)" strokeWidth={3} strokeLinecap="round" transform={`rotate(${s.dial === 'pfc' ? 40 : -20} 53 133)`} />
    </>
  )
}

// ───────────────────────── Which way three phases turn ─────────────────────────

const LINES = ['L1', 'L2', 'L3'] as const
const LEAD = ['brown', 'black', 'grey'] as const
/** A phase rotation tester: its three leads on three lines, and the way that they make it turn. */
export function Turning({ s }: { s: Of<'turning'> }) {
  const right = s.way !== 'wrong'
  // the leads are where they should be: it is two cores of the cable that are over, and that is all that it ever takes
  const core = right ? [0, 1, 2] : [0, 2, 1]
  const at = [40, 100, 160]
  const arrow = right ? 'M 82 48 A 38 38 0 1 1 49 67' : 'M 82 48 A 38 38 0 1 0 115 67'
  return (
    <>
      <rect x={8} y={6} width={148} height={188} rx={16} className="sh-body" />
      {LINES.map((l, i) => (
        <g key={l}>
          <circle cx={50 + i * 32} cy={22} r={5} fill={s.way ? 'var(--lit)' : 'var(--back)'} stroke="var(--edge)" />
          <text x={50 + i * 32} y={38} textAnchor="middle" className="sh-dim" style={{ fontSize: 10 }}>
            {l}
          </text>
        </g>
      ))}
      <circle cx={82} cy={98} r={50} className="sh-back" />
      {s.way && (
        <>
          <g className={right ? 'lv-turn' : 'lv-turn back'} style={{ transformOrigin: '82px 98px' }}>
            <g transform="translate(0 12)">
              <path d={arrow} fill="none" stroke={right ? 'var(--good)' : 'var(--wrong)'} strokeWidth={8} strokeLinecap="round" />
              <path d={right ? 'M 38 72 L 53 56 L 60 76 Z' : 'M 126 72 L 111 56 L 104 76 Z'} fill={right ? 'var(--good)' : 'var(--wrong)'} stroke={right ? 'var(--good)' : 'var(--wrong)'} strokeWidth={3} strokeLinejoin="round" />
            </g>
          </g>
          <text x={82} y={171} textAnchor="middle" style={{ fontSize: 13.5, fontWeight: 800 }}>
            {TURNS[s.way].word}
          </text>
          <Mark x={148} y={186} good={right} r={10} />
        </>
      )}
      {at.map((y, i) => {
        const y0 = 78 + i * 22
        return (
          <g key={i}>
            <LeadTo d={`M 154 ${y0} C 184 ${y0}, 172 ${y}, 200 ${y}`} tone={LEAD[i]} />
            <circle cx={154} cy={y0} r={4.6} fill={ink(LEAD[i])} stroke="var(--case)" strokeWidth={1.4} />
            <g className="sh-clip">
              <path d={`M 222 ${y} H 240`} stroke="var(--case)" strokeWidth={4.4} strokeLinecap="round" />
              <path d={`M 222 ${y} H 240`} stroke="#c3cad3" strokeWidth={2.6} strokeLinecap="round" />
              <path d={`M 200 ${y} H 222`} stroke="var(--case)" strokeWidth={12} strokeLinecap="round" />
              <path d={`M 200 ${y} H 222`} stroke={ink(LEAD[i])} strokeWidth={10} strokeLinecap="round" />
            </g>
          </g>
        )
      })}
      {LINES.map((l, i) => (
        <g key={l}>
          <Wire d={`M 264 ${at[i]} C 304 ${at[i]}, 306 ${at[core[i]]}, 346 ${at[core[i]]} H 358`} tone={LEAD[core[i]]} thick={6} />
          <rect x={240} y={at[i] - 13} width={34} height={26} rx={5} className="sh-brass" />
          <text x={257} y={at[i] + 4.6} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 13 }}>
            {l}
          </text>
        </g>
      ))}
    </>
  )
}

// ───────────────────────── What each type of RCD sees ─────────────────────────

const across = (n: number, y: (t: number) => number, w: number) => Array.from({ length: n + 1 }, (_, i) => `${i ? 'L' : 'M'} ${((i * w) / n).toFixed(1)} ${(-y(i / n)).toFixed(1)}`).join(' ')
const sine = (t: number, times: number) => Math.sin(t * times * 2 * Math.PI)
/** Each sort of current, from nothing: half as high as `h`, and as wide as `w`. */
const SHAPE: Record<keyof typeof WAVES, (w: number, h: number) => string> = {
  ac: (w, h) => across(48, (t) => (h / 2) * sine(t, 2), w),
  pulses: (w, h) => across(60, (t) => Math.max(0, h * 0.8 * sine(t, 3)) - h * 0.3, w),
  fast: (w, h) => across(150, (t) => h * 0.34 * sine(t, 1) + h * 0.17 * sine(t, 16), w),
  dc: (w, h) => across(1, () => h * 0.2, w),
}
/** The marks that are on the front of one, over each other as makers put them. */
const SIGN: Record<RcdType, (keyof typeof WAVES)[]> = { AC: ['ac'], A: ['ac', 'pulses'], F: ['ac', 'pulses', 'fast'], B: ['ac', 'pulses', 'dc'] }

export function Waves({ s }: { s: Of<'waves'> }) {
  const sign = SIGN[s.type]
  return (
    <>
      <rect x={4} y={6} width={100} height={188} rx={10} className="sh-body" />
      <text x={54} y={30} textAnchor="middle" className="sh-dim" style={{ fontSize: 11.5 }}>
        Type
      </text>
      <text x={54} y={62} textAnchor="middle" style={{ fontSize: 32, fontWeight: 800 }}>
        {s.type}
      </text>
      {sign.map((k, i) => {
        const y = 78 + i * 36 + (3 - sign.length) * 18
        return (
          <g key={k}>
            <rect x={20} y={y} width={68} height={32} rx={3} className="sh-back" />
            <g transform={`translate(28 ${y + 16})`}>
              <path d={SHAPE[k](52, 20)} className="sh-line" strokeWidth={2} />
              {k !== 'ac' && k !== 'fast' && <path d={`M 0 ${k === 'dc' ? 4 : 9} H 52`} className="sh-line" strokeWidth={1.4} strokeDasharray={k === 'dc' ? '9 5' : '4 3'} />}
            </g>
          </g>
        )
      })}
      {(Object.keys(WAVES) as (keyof typeof WAVES)[]).map((k, i) => {
        const [x, y] = [112 + (i % 2) * 125, 6 + Math.floor(i / 2) * 96]
        const sees = (WAVES[k].seen as readonly RcdType[]).includes(s.type)
        return (
          <g key={k}>
            <rect x={x} y={y} width={119} height={92} rx={9} className="sh-tag" />
            <g transform={`translate(${x + 12} ${y + 26})`} opacity={sees ? 1 : 0.5}>
              <path d="M 0 0 H 78" className="sh-faint" strokeWidth={1} />
              <path d={SHAPE[k](78, 28)} fill="none" stroke={sees ? 'var(--good)' : 'var(--ink)'} strokeWidth={2.4} strokeLinejoin="round" />
            </g>
            <Mark x={x + 104} y={y + 16} good={sees} r={9} />
            <text x={x + 10} y={y + 60} style={{ fontSize: 12, fontWeight: 700 }}>
              {WAVES[k].name}
            </text>
            <Words x={x + 10} y={y + 76} at="start" wide={104} size={10} most={2} cls="sh-dim">
              {WAVES[k].from}
            </Words>
          </g>
        )
      })}
    </>
  )
}

// ───────────────────────── An arc ─────────────────────────

/** A spark, and the heat that it makes. */
const Spark = ({ x, y, up }: { x: number; y: number; up?: boolean }) => (
  <g transform={`translate(${x} ${y})${up ? ' rotate(90)' : ''}`}>
    <circle r={24} fill="var(--lit)" opacity={0.3} />
    <circle r={14} fill="var(--lit)" opacity={0.55} />
    <path d="M -15 0 L -6 -6 L -3 5 L 4 -7 L 7 4 L 15 0" fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
    <path d="M -15 0 L -6 -6 L -3 5 L 4 -7 L 7 4 L 15 0" fill="none" stroke="var(--wrong)" strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
  </g>
)
/** What would switch it off. A question mark is a thing that only might. */
const Sees = ({ x, name, says }: { x: number; name: string; says: boolean | undefined }) => (
  <g>
    <rect x={x} y={154} width={112} height={38} rx={8} className="sh-tag" />
    <text x={x + 12} y={178} style={{ fontSize: 13, fontWeight: 700 }}>
      {name}
    </text>
    {says === undefined ? (
      <g>
        <circle cx={x + 96} cy={173} r={9} fill="var(--dim)" />
        <text x={x + 96} y={178} textAnchor="middle" className="sh-white" style={{ fontSize: 14, fontWeight: 800 }}>
          ?
        </text>
      </g>
    ) : (
      <Mark x={x + 96} y={173} good={says} r={9} />
    )}
  </g>
)
export function Arc({ s }: { s: Of<'arc'> }) {
  const loose = s.of === 'loose'
  return (
    <>
      <rect x={0} y={18} width={360} height={112} rx={20} fill="var(--w-grey)" opacity={0.34} />
      <rect x={0} y={18} width={52} height={112} rx={18} fill="var(--w-grey)" stroke="var(--edge)" strokeWidth={1.6} />
      <rect x={308} y={18} width={52} height={112} rx={18} fill="var(--w-grey)" stroke="var(--edge)" strokeWidth={1.6} />
      <Wire d="M 40 48 H 330" tone="brown" thick={18} />
      <Wire d="M 40 100 H 330" tone="blue" thick={18} />
      {loose && (
        <>
          <rect x={166} y={34} width={42} height={28} fill="var(--panel)" />
          <path d="M 150 48 H 174 M 200 48 H 224" stroke="#c88a4a" strokeWidth={9} strokeLinecap="round" />
          <Spark x={187} y={48} />
        </>
      )}
      {!loose && (
        <>
          <path d="M 170 57 L 178 48 L 187 58 L 196 47 L 205 57 V 62 H 170 Z M 170 91 L 180 100 L 188 90 L 197 101 L 205 91 V 86 H 170 Z" fill="var(--panel)" />
          <path d="M 174 48 H 200 M 174 100 H 200" stroke="#c88a4a" strokeWidth={9} strokeLinecap="round" />
          <Spark x={187} y={74} up />
        </>
      )}
      <text x={120} y={53} textAnchor="middle" className="sh-white" style={{ fontSize: 11 }}>
        Line
      </text>
      <text x={120} y={105} textAnchor="middle" className="sh-white" style={{ fontSize: 11 }}>
        Neutral
      </text>
      {each(3, (i) => (
        <Sees x={4 + i * 120} name={['Breaker', 'RCD', 'AFDD'][i]} says={[loose ? false : undefined, false, true][i]} />
      ))}
      <text x={180} y={147} textAnchor="middle" className="sh-dim" style={{ fontSize: 10.5 }}>
        Would it switch off?
      </text>
    </>
  )
}
