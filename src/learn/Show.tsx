// What is in the hands, drawn: the tester as it is set and what it says, where the wires go, a ring with its ends joined, the way that the
// current goes. A lesson asks for one by what it is of, never by how it looks, and everything that can be asked for is in src/model/shows.ts.
//
// HOW ONE IS ASKED FOR, ON A SLIDE
//   show: { t: 'meter', dial: 'low-ohms', reads: '{r1: Sockets — ground floor}', good: true, leads: [{ to: 'Leg 1, line', tone: 'red' }, …] }
//   show: { t: 'terminals', of: 'socket', cores: [{ from: 'Leg 1', to: 'L', tone: 'brown' }, …], probes: ['L', 'E'], reads: '0 V', good: true }
//   show: { t: 'ring', step: 'crossed', circuit: 'Sockets — ground floor' }      its figures are the ones the app works out for that ring
//   show: { t: 'path', of: 'loop', circuit: 'Cooker' }                          how it is earthed is as the build is
//   show: { t: 'halve', of: 13, cut: 7, reads: ['Over 999 MΩ', '0.01 MΩ'], bad: 2 }   a fault found by halves: what is on one cable, opened in the middle
//   show: { t: 'scale', marks: [{ name: 'Read', at: '{read zs: Cooker}', good: true }], most: { name: '0.8 of the limit', at: '{max read: Cooker}' } }
//   show: { t: 'origin', earth: 'off', reads: '{ze}' }, { t: 'turning', way: 'wrong' }, { t: 'waves', type: 'A' }, { t: 'arc', of: 'loose' }
//   show: { t: 'phases', amps: [10, 40, 10], fuse: 63 }                         what is left over for the neutral is worked out
//   show: { t: 'kit', things: ['volts', 'proving-unit', 'lock', 'tag'] }
//   show: { t: 'parts', of: 'gland', lit: ['Armour', 'Cone'] }
//   show: { t: 'table', rows: [['Reads', 'What it means'], ['0.38 Ω at each', 'The ring is right']], mark: [2, 2] }
//   show: { t: 'code', code: 'C2', words: 'No RCD on sockets that can be used outside' }
//   show: { t: 'press', keys: ['Model', 'Build', 'Room'] }                      buttons of the app itself, for a lesson on using it
//   show: { t: 'draw', rooms: [{ name: 'Hall', x: 0, y: 0, w: 2, d: 4 }], fit: [{ what: 'door', room: 'Hall', wall: 'left', at: 0.7 }], finger: 'fit' }
// One drawing has one thing to say. A figure is never typed in where the build has it.

import { useContext, useId } from 'react'
import { CODES, DIALS, type Dial, sayShow, type Lead, type Show as Said, type Sums } from '../model/shows'
import { H, LeadTo, Lcd, Mark, Still, Tag, W, Wire, Words, each, ink } from './draw'
import { Cutaway } from './Cutaways'
import { Draw, Press } from './Fingers'
import { Fitting } from './Fittings'
import { Halves } from './Halves'
import { Kit } from './Kit'
import { Arc, Origin, Scale, Turning, Waves } from './Live'
import { PathOf, Ring } from './Paths'
import { Phases } from './Phases'
import './show.css'

type Of<T extends Said['t']> = Extract<Said, { t: T }>

export default function Show({ show, sums, still, label }: { show: Said; sums?: Sums; still?: boolean; label?: string }) {
  return (
    <Still.Provider value={!!still}>
      <svg className={`show${still ? ' still' : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? sayShow(show)} preserveAspectRatio="xMidYMid meet">
        {show.t === 'meter' ? <Meter s={show} /> : show.t === 'terminals' ? <Fitting s={show} /> : show.t === 'ring' ? <Ring s={show} sums={sums} /> : show.t === 'path' ? <PathOf s={show} sums={sums} /> : show.t === 'halve' ? <Halves s={show} /> : show.t === 'scale' ? <Scale s={show} /> : show.t === 'origin' ? <Origin s={show} /> : show.t === 'turning' ? <Turning s={show} /> : show.t === 'phases' ? <Phases s={show} /> : show.t === 'waves' ? <Waves s={show} /> : show.t === 'arc' ? <Arc s={show} /> : show.t === 'kit' ? <Kit s={show} /> : show.t === 'parts' ? <Cutaway s={show} /> : show.t === 'table' ? <Table s={show} /> : show.t === 'press' ? <Press s={show} /> : show.t === 'draw' ? <Draw s={show} /> : <Code s={show} />}
      </svg>
    </Still.Provider>
  )
}

// ───────────────────────── A tester ─────────────────────────

const TESTER = (Object.keys(DIALS) as Dial[]).filter((k) => DIALS[k].on === 'tester')
/** Round the switch, from the bottom on the left to the bottom on the right. The longest name is at the top, where there is room for it. */
const ROUND: Dial[] = ['low-ohms', 'insulation', 'loop', 'loop-no-trip', 'pfc', 'rcd', 'earth']

/** Leads from the side of a tester, each to a box with the name of what it is on. */
function Leads({ leads, from, x = 244 }: { leads: readonly Lead[]; from: [number, number, number]; x?: number }) {
  const at = leads.length === 1 ? [100] : leads.length === 2 ? [62, 138] : [40, 100, 160]
  const [fx, fy, gap] = from
  return leads.map((l, i) => {
    const y0 = fy + i * gap
    const y = at[i]
    return (
      <g key={i}>
        <LeadTo d={`M ${fx} ${y0} C ${fx + 34} ${y0}, ${x - 72} ${y}, ${x - 36} ${y}`} tone={l.tone} />
        <circle cx={fx} cy={y0} r={4.4} fill={ink(l.tone)} stroke="var(--case)" strokeWidth={1.4} />
        <g className="sh-clip">
          <path d={`M ${x - 14} ${y} H ${x + 1}`} stroke="var(--case)" strokeWidth={4.4} strokeLinecap="round" />
          <path d={`M ${x - 14} ${y} H ${x + 1}`} stroke="#c3cad3" strokeWidth={2.6} strokeLinecap="round" />
          <path d={`M ${x - 38} ${y} H ${x - 16}`} stroke="var(--case)" strokeWidth={12} strokeLinecap="round" />
          <path d={`M ${x - 38} ${y} H ${x - 16}`} stroke={ink(l.tone)} strokeWidth={10} strokeLinecap="round" />
        </g>
        <Tag x={x} y={y} w={W - x - 6} h={40}>
          {l.to}
        </Tag>
      </g>
    )
  })
}

function Meter({ s }: { s: Of<'meter'> }) {
  const d = DIALS[s.dial]
  const leads: readonly Lead[] = s.leads ?? d.leads
  if (d.on === 'volts') return <Volts s={s} leads={leads} />
  if (d.on === 'pat') return <Appliance s={s} leads={leads} />
  if (d.on === 'clamp') return <Clamp s={s} leads={leads} />
  return (
    <>
      <Leads leads={leads} from={[154, leads.length > 2 ? 122 : 134, 22]} />
      <rect x={8} y={6} width={148} height={188} rx={16} className="sh-body" />
      <Lcd x={18} y={15} w={128} h={62} head={s.at ?? d.name} reads={s.reads} good={s.good} />
      {ROUND.filter((k) => TESTER.includes(k)).map((k, i) => {
        const a = ((i - 3) * 41 * Math.PI) / 180
        const [x, y] = [82 + Math.sin(a) * 41, 140 - Math.cos(a) * 41]
        const on = k === s.dial
        return (
          <g key={k}>
            {on && <path d={`M 82 140 L ${82 + Math.sin(a) * 34} ${140 - Math.cos(a) * 34}`} stroke="var(--lit)" strokeWidth={5} strokeLinecap="round" />}
            <text x={x} y={y + 3.4} textAnchor={i === 3 ? 'middle' : i < 3 ? 'end' : 'start'} className={on ? '' : 'sh-dim'} style={{ fontSize: on ? 11.5 : 9, fontWeight: on ? 800 : 500 }}>
              {DIALS[k].short}
            </text>
          </g>
        )
      })}
      <circle cx={82} cy={140} r={24} className="sh-back" />
      <Turned at={(ROUND.indexOf(s.dial) - 3) * 41} />
      <rect x={18} y={176} width={34} height={11} rx={5.5} fill="var(--lit)" />
      <text x={35} y={184.4} textAnchor="middle" style={{ fontSize: 8, fill: '#241a06', fontWeight: 800 }}>
        TEST
      </text>
    </>
  )
}
const Turned = ({ at }: { at: number }) => (
  <g transform={`rotate(${at} 82 140)`}>
    <rect x={77.4} y={120} width={9.2} height={40} rx={4.6} fill="var(--edge)" />
    <path d="M 82 123 V 131" stroke="var(--lit)" strokeWidth={3} strokeLinecap="round" />
  </g>
)

const STEPS = [690, 400, 230, 120, 50, 12]
/** A two-pole tester, with a lamp for each voltage that it can see. On a proving unit, both of its probes are on the studs of that. */
function Volts({ s, leads }: { s: Of<'meter'>; leads: readonly Lead[] }) {
  const n = s.reads ? Number(/\d[\d,]*(\.\d+)?/.exec(s.reads)?.[0].replace(/,/g, '') ?? (s.reads === 'All lit' ? 690 : 0)) : 0
  const proving = s.dial === 'proving'
  return (
    <>
      {proving ? (
        <>
          <rect x={236} y={56} width={116} height={132} rx={12} className="sh-body" />
          <Words x={294} y={154} wide={104} size={11.5}>
            Proving unit
          </Words>
          <circle cx={294} cy={128} r={5} fill={n ? 'var(--good)' : 'var(--edge)'} />
          {[262, 326].map((x, i) => (
            <g key={x}>
              <circle cx={x} cy={92} r={11} className="sh-brass" />
              <path d={`M ${x} 92 V 62`} stroke="#c3cad3" strokeWidth={3} strokeLinecap="round" className="sh-clip" />
              <path d={`M ${x} 60 V 34`} stroke="var(--case)" strokeWidth={13} strokeLinecap="round" className="sh-clip" />
              <path d={`M ${x} 60 V 34`} stroke={ink(i ? 'black' : 'red')} strokeWidth={11} strokeLinecap="round" className="sh-clip" />
              <LeadTo d={`M 104 ${i ? 74 : 44} C ${i ? 176 : 170} ${i ? 74 : 44}, ${x - 40} ${i ? -8 : 4}, ${x} ${i ? 26 : 28}`} tone={i ? 'black' : 'red'} />
            </g>
          ))}
        </>
      ) : (
        <Leads leads={leads} from={[104, leads.length > 1 ? 84 : 100, 34]} />
      )}
      <rect x={12} y={6} width={94} height={188} rx={22} className="sh-body" />
      <Lcd x={21} y={16} w={76} h={40} reads={s.reads} good={s.good} />
      {STEPS.map((v, i) => {
        const y = 73 + i * 17
        const lit = n >= v * 0.93
        return (
          <g key={v}>
            <text x={62} y={y + 3.6} textAnchor="end" className={lit ? '' : 'sh-dim'} style={{ fontSize: 10 }}>
              {v}
            </text>
            {lit && <rect x={67} y={y - 7} width={24} height={14} rx={7} className="sh-halo" />}
            <rect x={70} y={y - 4} width={18} height={8} rx={4} fill={lit ? (v > 50 ? 'var(--w-red)' : 'var(--lit)') : 'var(--edge)'} />
          </g>
        )
      })}
      <text x={59} y={183} textAnchor="middle" className="sh-dim" style={{ fontSize: 10 }}>
        volts
      </text>
    </>
  )
}

/** An appliance tester: the plug goes in the front of it, and the clip on the metal of the case. */
function Appliance({ s, leads }: { s: Of<'meter'>; leads: readonly Lead[] }) {
  return (
    <>
      <path d="M 122 146 C 190 206, 214 150, 262 150" className="sh-case" strokeWidth={7} />
      <path d="M 122 146 C 190 206, 214 150, 262 150" className="sh-wire" stroke="var(--w-black)" strokeWidth={4.6} />
      <rect x={8} y={6} width={150} height={188} rx={16} className="sh-body" />
      <Lcd x={18} y={16} w={130} h={62} head={s.at ?? DIALS[s.dial].name} reads={s.reads} good={s.good} />
      <text x={34} y={112} textAnchor="middle" style={{ fontSize: 11 }}>
        {DIALS[s.dial].short}
      </text>
      <circle cx={34} cy={140} r={15} fill="var(--lit)" />
      <text x={34} y={143.4} textAnchor="middle" style={{ fontSize: 9.5, fill: '#241a06', fontWeight: 800 }}>
        TEST
      </text>
      <rect x={70} y={92} width={78} height={92} rx={8} className="sh-back" />
      <rect x={84} y={106} width={50} height={52} rx={12} fill="var(--case)" />
      <rect x={86} y={108} width={46} height={48} rx={10} fill="var(--body)" />
      <path d="M 109 114 V 126" className="sh-line" strokeWidth={4} />
      <text x={109} y={175} textAnchor="middle" className="sh-dim" style={{ fontSize: 10 }}>
        its plug
      </text>
      <rect x={252} y={72} width={100} height={108} rx={10} className="sh-back" />
      <rect x={262} y={84} width={80} height={12} rx={3} fill="#c3cad3" stroke="var(--edge)" />
      <Words x={302} y={132} wide={90}>
        The appliance
      </Words>
      {leads.slice(0, 1).map((l) => (
        <g key={l.to}>
          <LeadTo d="M 158 40 C 210 20, 258 26, 290 78" tone={l.tone} />
          <path d="M 284 74 L 292 92 M 296 72 L 294 92" stroke={ink(l.tone)} strokeWidth={5} strokeLinecap="round" className="sh-clip" />
          <Words x={318} y={34} wide={82} size={10.5} most={3}>
            {l.to}
          </Words>
        </g>
      ))}
    </>
  )
}

function Clamp({ s, leads }: { s: Of<'meter'>; leads: readonly Lead[] }) {
  const gap = 11
  const y0 = 50 - ((leads.length - 1) * gap) / 2
  return (
    <>
      <circle cx={83} cy={50} r={36} fill="none" stroke="var(--edge)" strokeWidth={16} />
      <circle cx={83} cy={50} r={36} fill="none" stroke="var(--body)" strokeWidth={13.4} />
      {leads.map((l, i) => (
        <Wire key={i} d={`M 0 ${y0 + i * gap} H 180 C 214 ${y0 + i * gap}, 214 ${leads.length === 1 ? 50 : 34 + i * 44}, 240 ${leads.length === 1 ? 50 : 34 + i * 44}`} tone={l.tone} thick={6} />
      ))}
      {/* the near side of the jaws is over the wires, and the far side is behind them */}
      <path d="M 83 14 A 36 36 0 0 0 83 86" fill="none" stroke="var(--edge)" strokeWidth={16} />
      <path d="M 83 14 A 36 36 0 0 0 83 86" fill="none" stroke="var(--body)" strokeWidth={13.4} />
      <path d="M 83 5 V 23" className="sh-line" strokeWidth={2} />
      <rect x={34} y={82} width={98} height={112} rx={16} className="sh-body" />
      <Lcd x={42} y={94} w={82} h={44} reads={s.reads} good={s.good} />
      <circle cx={83} cy={166} r={16} className="sh-back" />
      <path d="M 83 166 V 153" stroke="var(--lit)" strokeWidth={4} strokeLinecap="round" />
      {leads.map((l, i) => (
        <Tag key={i} x={240} y={leads.length === 1 ? 50 : 34 + i * 44} w={114} h={36}>
          {l.to}
        </Tag>
      ))}
      {s.at && (
        <Words x={206} y={168} wide={130} at="start" cls="sh-dim">
          {s.at}
        </Words>
      )}
    </>
  )
}

// ───────────────────────── Words in rows, and a code ─────────────────────────

function Table({ s }: { s: Of<'table'> }) {
  const cols = s.rows[0].length
  // a column is as wide as what is in it, within reason
  const long = Array.from({ length: cols }, (_, c) => Math.min(26, Math.max(7, ...s.rows.map((r) => (r[c].length > 14 ? 8 + r[c].length / 3 : r[c].length)))))
  const all = long.reduce((a, b) => a + b, 0)
  const wide = long.map((n) => ((W - 8) * n) / all)
  const left = wide.map((_, i) => 4 + wide.slice(0, i).reduce((a, b) => a + b, 0))
  const head = 34
  const tall = (H - 8 - head) / (s.rows.length - 1)
  const size = s.rows.length > 3 || cols > 3 ? 11 : 12
  const clip = useId()
  return (
    <>
      <clipPath id={clip}>
        <rect x={4} y={4} width={W - 8} height={H - 8} rx={10} />
      </clipPath>
      <rect x={4} y={4} width={W - 8} height={H - 8} rx={10} fill="var(--back)" />
      <rect x={4} y={4} width={W - 8} height={head} fill="var(--body)" clipPath={`url(#${clip})`} />
      {s.rows.map((r, i) =>
        r.map((cell, c) => {
          const [y, h] = i ? [4 + head + (i - 1) * tall, tall] : [4, head]
          const on = s.mark?.[0] === i + 1 && s.mark[1] === c + 1
          return (
            <g key={`${i}.${c}`}>
              {on && <rect x={left[c] + 3} y={y + 3} width={wide[c] - 6} height={h - 6} rx={6} fill="var(--accent-soft)" stroke="var(--lit)" strokeWidth={2} />}
              <Words x={left[c] + 10} y={y + h / 2} at="start" wide={wide[c] - 16} size={i ? size : 10.5} most={Math.max(2, Math.floor(h / 13))} cls={i ? '' : 'sh-dim'}>
                {cell}
              </Words>
            </g>
          )
        }),
      )}
      {each(s.rows.length - 1, (i) => (
        <path d={`M 4 ${4 + head + i * tall} H ${W - 4}`} className="sh-faint" strokeWidth={1} />
      ))}
      <rect x={4} y={4} width={W - 8} height={H - 8} rx={10} fill="none" stroke="var(--edge)" strokeWidth={1.4} />
    </>
  )
}

const CODE_INK = { C1: '#d92139', C2: '#ff7a1a', C3: '#f5c518', FI: '#9a6cf0' } as const
/** A line of a report, with its code. */
function Code({ s }: { s: Of<'code'> }) {
  const still = useContext(Still)
  return (
    <>
      <rect x={4} y={18} width={W - 8} height={164} rx={12} className="sh-back" />
      <rect x={18} y={34} width={76} height={64} rx={12} fill={CODE_INK[s.code]} />
      <text x={56} y={77} textAnchor="middle" style={{ fontSize: 31, fontWeight: 800, fill: s.code === 'C1' || s.code === 'FI' ? '#fff' : '#201400' }}>
        {s.code}
      </text>
      <Words x={110} y={66} at="start" wide={232} size={14} most={4}>
        {s.words}
      </Words>
      <path d={`M 18 114 H ${W - 18}`} className="sh-faint" strokeWidth={1} />
      <Words x={18} y={146} at="start" wide={W - 40} size={12.5} most={3} cls="sh-dim">
        {CODES[s.code]}
      </Words>
      {!still && s.code === 'C1' && <Mark x={W - 24} y={36} good={false} r={8} />}
    </>
  )
}
