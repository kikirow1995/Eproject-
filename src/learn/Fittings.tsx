// Where the wires go: the back of a socket, a rose, the inside of a board. Every one is laid out in the same 250 by 160, with its cables coming
// in from boxes with their names on, so that there is room beside it for what a tester says.

import type { ReactNode } from 'react'
import { type Core, type Fitting as Kind, FITTINGS, type Show, type Tone } from '../model/shows'
import { type Ink, Lcd, LeadTo, Mark, Probe, Wire, Words, each } from './draw'

/** Where a terminal is, and whether what goes to it comes down from above. */
type At = [x: number, y: number, above?: 'above']
interface Plate {
  at: Record<string, At>
  body: ReactNode
  /** The ends of leads that are part of the thing, and what colour those are. */
  lead?: Record<string, Ink>
}
const row = (names: readonly string[], y: number, from: number, gap: number): Record<string, At> => Object.fromEntries(names.map((n, i) => [n, [from + i * gap, y]]))
const Plate = ({ x, y, w, h, r = 12 }: { x: number; y: number; w: number; h: number; r?: number }) => <rect x={x} y={y} width={w} height={h} rx={r} className="sh-body" />
const Inner = ({ x, y, w, h, r = 8 }: { x: number; y: number; w: number; h: number; r?: number }) => <rect x={x} y={y} width={w} height={h} rx={r} className="sh-back" />
const Name = ({ x, y, size = 10, children }: { x: number; y: number; size?: number; children: string }) => (
  <text x={x} y={y} textAnchor="middle" className="sh-dim" style={{ fontSize: size }}>
    {children}
  </text>
)
const Hole = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={4} className="sh-faint" />
/** Two in and two out, the way that a spur, a cooker switch and an isolator all are. */
const doublePole = (more: ReactNode): Plate => ({
  at: { 'L supply': [62, 54], 'N supply': [98, 54], 'L load': [152, 54], 'N load': [188, 54], E: [125, 108] },
  body: (
    <>
      <Plate x={32} y={6} w={186} h={134} />
      <Inner x={42} y={20} w={76} h={52} />
      <Inner x={132} y={20} w={76} h={52} />
      <Name x={80} y={35}>
        Supply
      </Name>
      <Name x={170} y={35}>
        Load
      </Name>
      {more}
    </>
  ),
})

const PLATES: Record<Kind, Plate> = {
  socket: {
    at: { E: [125, 34], L: [90, 84], N: [160, 84] },
    body: (
      <>
        <Plate x={59} y={6} w={132} h={132} />
        <Inner x={72} y={18} w={106} h={88} />
        <Hole x={66} y={72} />
        <Hole x={184} y={72} />
      </>
    ),
  },
  switch: {
    at: { COM: [98, 44], L1: [154, 44], E: [125, 108] },
    body: (
      <>
        <Plate x={59} y={6} w={132} h={132} />
        <Inner x={72} y={22} w={106} h={46} />
      </>
    ),
  },
  'two-way': {
    at: { COM: [125, 32], L1: [92, 72], L2: [158, 72], E: [125, 116] },
    body: (
      <>
        <Plate x={59} y={6} w={132} h={132} />
        <Inner x={70} y={14} w={110} h={76} />
      </>
    ),
  },
  intermediate: {
    at: { A1: [70, 48], A2: [102, 48], B1: [148, 48], B2: [180, 48], E: [125, 110] },
    body: (
      <>
        <Plate x={44} y={6} w={162} h={134} />
        <Inner x={54} y={16} w={64} h={52} />
        <Inner x={132} y={16} w={64} h={52} />
        <Name x={86} y={30}>
          Pair A
        </Name>
        <Name x={164} y={30}>
          Pair B
        </Name>
      </>
    ),
  },
  spur: doublePole(
    <>
      <rect x={112} y={26} width={26} height={12} rx={3} fill="var(--case)" stroke="var(--edge)" strokeWidth={1.4} />
      <Name x={125} y={52} size={9}>
        fuse
      </Name>
    </>,
  ),
  cooker: doublePole(null),
  isolator: doublePole(
    <g transform="translate(125 46)">
      <circle r={9} className="sh-faint" />
      <path d="M 0 -6 V 6" className="sh-line" strokeWidth={3} />
    </g>,
  ),
  light: {
    at: { N: [76, 62], Loop: [125, 62], SL: [174, 62], E: [125, 114] },
    body: (
      <>
        <circle cx={125} cy={74} r={71} className="sh-body" />
        <circle cx={125} cy={22} r={7} className="sh-back" />
      </>
    ),
  },
  shower: {
    at: { L: [76, 66], N: [125, 66], E: [174, 66] },
    body: (
      <>
        <Plate x={34} y={8} w={182} h={130} />
        <Inner x={48} y={44} w={154} h={44} />
        <path d="M 60 26 H 190" className="sh-faint" strokeWidth={5} />
      </>
    ),
  },
  'isolator-3': {
    at: { ...row(['L1 in', 'L2 in', 'L3 in', 'N in'], 54, 26, 28), ...row(['L1 out', 'L2 out', 'L3 out', 'N out'], 54, 140, 28), E: [125, 112] },
    body: (
      <>
        <Plate x={4} y={6} w={242} h={134} />
        <Name x={68} y={32}>
          In
        </Name>
        <Name x={182} y={32}>
          Out
        </Name>
      </>
    ),
  },
  'fan-isolator': {
    at: { ...row(['L in', 'SL in', 'N in'], 54, 44, 32), ...row(['L out', 'SL out', 'N out'], 54, 142, 32), E: [125, 112] },
    body: (
      <>
        <Plate x={20} y={6} w={210} h={134} />
        <Name x={76} y={32}>
          In
        </Name>
        <Name x={174} y={32}>
          Out
        </Name>
      </>
    ),
  },
  board: {
    at: { 'L in': [62, 98, 'above'], 'N in': [84, 98, 'above'], 'Way 1': [118, 98, 'above'], 'Way 2': [142, 98, 'above'], 'Way 3': [166, 98, 'above'], 'Way 4': [190, 98, 'above'], 'N bar': [26, 120, 'above'], 'E bar': [226, 120, 'above'] },
    body: (
      <>
        <Plate x={4} y={50} w={242} h={146} />
        <path d="M 46 140 H 206" stroke="var(--edge)" strokeWidth={12} />
        <rect x={50} y={88} width={48} height={92} rx={4} className="sh-back" />
        <rect x={64} y={124} width={20} height={28} rx={3} fill="var(--w-red)" />
        <Name x={74} y={172} size={9}>
          Main
        </Name>
        {each(4, (i) => (
          <>
            <rect x={107 + i * 24} y={88} width={22} height={92} rx={4} className="sh-back" />
            <rect x={113 + i * 24} y={126} width={10} height={22} rx={2} fill="var(--dim)" />
            <Name x={118 + i * 24} y={172} size={10}>
              {String(i + 1)}
            </Name>
          </>
        ))}
        {[26, 226].map((x, k) => (
          <g key={x}>
            <rect x={x - 9} y={82} width={18} height={92} rx={4} className="sh-brass" />
            {each(5, (i) => (
              <circle cx={x} cy={94 + i * 17} r={3} fill="var(--brass-ink)" opacity={0.55} />
            ))}
            <Name x={x} y={189} size={9}>
              {k ? 'E bar' : 'N bar'}
            </Name>
          </g>
        ))}
      </>
    ),
  },
  rcbo: {
    at: { 'L out': [110, 82, 'above'], 'N out': [140, 82, 'above'], 'L in': [125, 144], 'N lead': [46, 134], 'FE lead': [204, 134] },
    lead: { 'N lead': 'blue', 'FE lead': 'cream' },
    body: (
      <>
        <Plate x={90} y={68} w={70} h={90} r={6} />
        <rect x={116} y={100} width={18} height={26} rx={3} fill="var(--dim)" />
        <rect x={138} y={104} width={14} height={10} rx={2} fill="var(--lit)" />
        <Wire d="M 92 124 C 70 124, 46 106, 46 126" tone="blue" thick={3.6} />
        <Wire d="M 158 124 C 180 124, 204 106, 204 126" tone="cream" thick={3.6} />
      </>
    ),
  },
  plug: {
    at: { E: [125, 32], N: [90, 84], L: [160, 84] },
    body: (
      <>
        <path d="M 78 8 H 172 Q 186 8 186 24 V 92 Q 186 108 166 118 L 146 132 H 104 L 84 118 Q 64 108 64 92 V 24 Q 64 8 78 8 Z" className="sh-body" />
        <rect x={151} y={30} width={18} height={36} rx={5} fill="var(--case)" stroke="var(--edge)" strokeWidth={1.4} />
        <Name x={160} y={26} size={9}>
          fuse
        </Name>
        <rect x={104} y={116} width={42} height={12} rx={4} className="sh-back" />
      </>
    ),
  },
  junction: { at: row(['L', 'N', 'SL', 'E'], 70, 59, 44), body: <Plate x={28} y={10} w={194} h={126} r={34} /> },
  charger: {
    at: { ...row(['L', 'N', 'E'], 92, 66, 38), CT: [188, 92] },
    body: (
      <>
        <Plate x={36} y={6} w={178} h={132} r={22} />
        <path d="M 126 18 L 114 42 H 124 L 120 58 L 136 34 H 126 Z" fill="var(--lit)" />
      </>
    ),
  },
  contactor: {
    at: { A1: [66, 70, 'above'], '1': [106, 70, 'above'], '3': [146, 70, 'above'], '5': [186, 70, 'above'], A2: [66, 130], '2': [106, 130], '4': [146, 130], '6': [186, 130] },
    body: (
      <>
        <Plate x={42} y={54} w={168} h={92} r={8} />
        {[106, 146, 186].map((x) => (
          <path key={x} d={`M ${x} 82 V 92 L ${x + 10} 106 M ${x} 110 V 118`} className="sh-line" />
        ))}
        <rect x={56} y={92} width={20} height={16} className="sh-back" />
      </>
    ),
  },
  thermostat: {
    at: row(['L', 'N', 'COM', 'NO', 'E'], 84, 47, 39),
    body: (
      <>
        <Plate x={20} y={6} w={210} h={132} />
        <circle cx={125} cy={38} r={20} className="sh-back" />
        <path d="M 125 38 L 136 28" className="sh-lit" />
      </>
    ),
  },
  fan: {
    at: { L: [76, 104], SL: [125, 104], N: [174, 104] },
    body: (
      <>
        <Plate x={48} y={4} w={154} h={136} r={16} />
        <circle cx={125} cy={46} r={34} className="sh-back" />
        {each(4, (i) => (
          <path d="M 125 46 C 131 32, 144 30, 146 38 C 144 46, 134 48, 125 46 Z" transform={`rotate(${i * 90} 125 46)`} fill="var(--edge)" />
        ))}
      </>
    ),
  },
  immersion: {
    at: { L: [84, 92], N: [125, 92], E: [166, 92] },
    body: (
      <>
        <circle cx={125} cy={74} r={70} className="sh-body" />
        <circle cx={125} cy={42} r={19} className="sh-back" />
        <path d="M 125 42 L 134 33" className="sh-lit" />
        <Name x={125} y={74} size={9}>
          thermostat
        </Name>
      </>
    ),
  },
  alarm: {
    at: { L: [84, 82], N: [125, 82], IC: [166, 82] },
    body: (
      <>
        <circle cx={125} cy={74} r={71} className="sh-body" />
        <circle cx={125} cy={74} r={56} className="sh-faint" />
      </>
    ),
  },
  'earth-bar': {
    at: row(FITTINGS['earth-bar'].terminals, 82, 25, 40),
    body: (
      <>
        <rect x={4} y={66} width={242} height={32} rx={5} className="sh-brass" />
        {FITTINGS['earth-bar'].terminals.map((n, i) => (
          <Name key={n} x={25 + i * 40} y={56}>
            {n}
          </Name>
        ))}
      </>
    ),
  },
}

/** What is on the terminal itself: the letter, where the plate says the rest. */
const onIt = (of: Kind, name: string) => (of === 'earth-bar' || of === 'board' ? '' : name.split(' ')[0])
const wideOf = (t: string) => Math.max(23, t.length * 7.6 + 9)

export function Fitting({ s }: { s: Extract<Show, { t: 'terminals' }> }) {
  const { at, body, lead } = PLATES[s.of]
  const cores = s.cores ?? []
  const right = !!(s.reads || s.probes?.length)
  // the cables, each over by the terminals that it goes to, so that as few wires as can be cross
  const from = [...new Set(cores.map((c) => c.from))].map((name) => {
    const mine = cores.filter((c) => c.from === name).sort((a, b) => at[a.to][0] - at[b.to][0])
    return { name, mine, mid: mine.reduce((n, c) => n + at[c.to][0], 0) / mine.length, above: mine.filter((c) => at[c.to][2]).length * 2 > mine.length }
  })
  const side = (above: boolean) => {
    const most = 250 / Math.max(1, from.filter((f) => f.above === above).length) - 5
    const all = from.filter((f) => f.above === above).sort((a, b) => a.mid - b.mid).map((f) => ({ ...f, x: f.mid, wide: Math.min(most, 122, Math.max(44, f.name.length * 5.8 + 14)) }))
    // each under what it goes to, moved over only as far as it has to be for the one beside it
    all.forEach((f, i) => i && (f.x = Math.max(f.x, all[i - 1].x + (all[i - 1].wide + f.wide) / 2 + 5)))
    const over = all.reduce((n, f) => n + f.x - f.mid, 0) / Math.max(1, all.length)
    all.forEach((f) => (f.x -= over))
    const [first, last] = [all[0], all[all.length - 1]]
    if (first) {
      const by = Math.max(0, first.wide / 2 + 1 - first.x) - Math.max(0, last.x + last.wide / 2 - 249)
      all.forEach((f) => (f.x += by))
    }
    return all
  }
  const cables = [...side(true), ...side(false)]
  // each wire has a place of its own on its terminal
  const placed = new Map<Core, number>()
  for (const name of Object.keys(at)) {
    const here = cables.flatMap((f) => f.mine.filter((c) => c.to === name))
    here.forEach((c, i) => placed.set(c, at[name][0] + (i - (here.length - 1) / 2) * (here.length > 3 ? 5.4 : 7)))
  }
  return (
    <g transform={right ? undefined : 'translate(55 0)'}>
      {body}
      {s.links?.map(([a, b], i) => {
        const [[ax, ay], [bx, by]] = [at[a], at[b]]
        const up = Math.min(ay, by) - 24
        return (
          <g key={i}>
            <path d={`M ${ax} ${ay} C ${ax} ${up}, ${bx} ${up}, ${bx} ${by}`} className="sh-case" strokeWidth={6.4} />
            <path d={`M ${ax} ${ay} C ${ax} ${up}, ${bx} ${up}, ${bx} ${by}`} className="sh-wire" stroke="var(--lit)" strokeWidth={4.4} />
          </g>
        )
      })}
      {cables.map((f) => {
        const k = f.above ? -1 : 1
        // one wire by itself has no sheath, and comes straight out of its box
        const y = f.above ? (f.mine.length > 1 ? 32 : 26) : f.mine.length > 1 ? 162 : 174
        const spread = Math.min(8, 30 / f.mine.length)
        return (
          <g key={f.name}>
            {f.mine.map((c, i) => {
              const x0 = f.x + (i - (f.mine.length - 1) / 2) * spread
              // one that is out from above stops short of its own cable
              const [x1, y1] = [placed.get(c)!, at[c.to][1] + k * (c.off ? (f.above ? Math.min(34, at[c.to][1] - 46) : 34) : 8)]
              const near = y1 + k * (c.off ? 0 : 17)
              // one that is out of its terminal is bent away from it, with its end made safe
              const end = c.off ? x1 + (x1 < f.x ? -9 : 9) : x1
              return (
                <g key={i}>
                  <Wire d={`M ${x0} ${y} C ${x0} ${y - k * 26}, ${end} ${near + k * 30}, ${end} ${near} L ${end} ${y1}`} tone={lead?.[c.to] ?? c.tone} thick={f.mine.length > 6 ? 3.4 : 4.4} sleeve={c.sleeve} sleeved={`M ${end} ${near + k * 3} L ${end} ${y1 + k * 2}`} />
                  {c.off && <rect x={end - 5} y={f.above ? y1 - 4 : y1 - 10} width={10} height={14} rx={3} fill="var(--dim)" stroke="var(--case)" />}
                </g>
              )
            })}
            {f.mine.length > 1 && <rect x={f.x - (f.mine.length * spread) / 2 - 4} y={f.above ? 22 : 160} width={f.mine.length * spread + 8} height={16} rx={3} fill="var(--w-grey)" stroke="var(--case)" strokeWidth={1.2} />}
            <rect x={f.x - f.wide / 2} y={f.above ? 1 : 174} width={f.wide} height={25} rx={6} className="sh-tag" />
            <Words x={f.x} y={f.above ? 13.5 : 186.5} wide={f.wide - 8} size={f.wide < 70 ? 9 : 10} most={2}>
              {f.name}
            </Words>
          </g>
        )
      })}
      {Object.entries(at).map(([name, [x, y]]) => {
        const text = onIt(s.of, name)
        const w = s.of === 'board' ? 16 : s.of === 'light' ? 40 : s.of === 'isolator-3' || s.of === 'fan-isolator' ? 25 : wideOf(text)
        const on = s.probes?.includes(name)
        if (s.of === 'board' && name.endsWith('bar')) return on ? <rect key={name} x={x - 13} y={78} width={26} height={100} rx={7} className="sh-halo" /> : null
        return (
          <g key={name}>
            {on && <rect x={x - w / 2 - 5} y={y - 15} width={w + 10} height={30} rx={8} className="sh-halo" />}
            {lead?.[name] ? <rect x={x - 6} y={y - 9} width={12} height={16} rx={3} fill="#c3cad3" stroke="var(--case)" /> : <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={4} className="sh-brass" />}
            {lead?.[name] ? (
              <Name x={x} y={y - 38}>
                {name}
              </Name>
            ) : text ? (
              <text x={x} y={y + 3.9} textAnchor="middle" className="sh-on-brass" style={{ fontSize: 11 }}>
                {text}
              </text>
            ) : (
              <circle cx={x} cy={y} r={4} fill="var(--brass-ink)" opacity={0.55} />
            )}
          </g>
        )
      })}
      {right && <Read s={s} at={at} />}
    </g>
  )
}

const PROBE: Tone[] = ['red', 'black', 'green']
/** What is read, and the probes that it is read with. */
function Read({ s, at }: { s: Extract<Show, { t: 'terminals' }>; at: Record<string, At> }) {
  const on = (s.probes ?? []).map((name) => at[name])
  return (
    <>
      {on.map(([x, y], i) => {
        // held to the side that it is on, clear of the terminals beside it
        const left = x < 120
        const lean = (left ? -1 : 1) * (26 - i * 5)
        const up = Math.min(40, y - 6)
        const [hx, hy] = [x + lean * 1.1, y - up * 1.1]
        // its lead goes over the top of the thing, and stays in the picture there: the first one highest
        const over = (3 + i * 7 - (36 + i * 10 + hy) / 8) / 0.75
        return (
          <g key={i}>
            <LeadTo d={left ? `M 260 ${36 + i * 10} C 214 ${over}, ${hx - 6} ${over}, ${hx} ${hy}` : `M ${274 + i * 26} 92 C ${274 + i * 26} ${128 + i * 8}, ${hx + 34} ${hy + 6}, ${hx} ${hy}`} tone={PROBE[i]} />
            <Probe x={x} y={y - 3} lean={lean} up={up} tone={PROBE[i]} />
          </g>
        )
      })}
      <rect x={258} y={22} width={98} height={72} rx={10} className="sh-body" />
      {s.reads ? (
        <Lcd x={264} y={29} w={86} h={42} reads={s.reads} good={s.good} />
      ) : (
        <>
          <Lcd x={264} y={29} w={86} h={42} />
          {s.good !== undefined && <Mark x={346} y={68} good={s.good} />}
        </>
      )}
    </>
  )
}
