// What the drawings of a lesson are all made with: wires in their colours, a display that settles on its figure, and words that keep to a width.
// Every drawing is 360 across and 200 down, whatever it is of, so that they are all the same to look at and one takes the place of another.

import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Tone } from '../model/shows'

export const W = 360
export const H = 200

/** Nothing in it moves: it is being made a picture of, or it is one of many in a list. */
export const Still = createContext(false)

/** Words broken into lines that are no wider than this. Letters cannot be measured before they are drawn: it goes by how wide they are as a rule. */
export function lines(text: string, wide: number, size = 11, most = 3): string[] {
  const fit = Math.max(4, Math.floor(wide / (size * 0.55)))
  const out: string[] = []
  for (const word of text.split(/\s+/)) {
    const last = out[out.length - 1]
    if (last !== undefined && `${last} ${word}`.length <= fit) out[out.length - 1] = `${last} ${word}`
    else out.push(word)
  }
  if (out.length > most) return [...out.slice(0, most - 1), `${out.slice(most - 1).join(' ').slice(0, fit - 1).trimEnd()}…`]
  return out
}

/** `y` is the middle of all of its lines. */
export function Words({ x, y, wide, size = 11, most, at = 'middle', cls = '', children }: { x: number; y: number; wide: number; size?: number; most?: number; at?: 'start' | 'middle' | 'end'; cls?: string; children: string }) {
  const all = lines(children, wide, size, most)
  const gap = size * 1.16
  return (
    <text x={x} textAnchor={at} className={cls} style={{ fontSize: size }}>
      {all.map((t, i) => (
        <tspan key={i} x={x} y={y + (i - (all.length - 1) / 2) * gap + size * 0.36}>
          {t}
        </tspan>
      ))}
    </text>
  )
}

/** The colours of cores and leads, and the cream of a lead that is an earth only for the thing to work. */
export type Ink = Tone | 'cream'
const inked = (t: Ink) => `var(--w-${t})`
/** A wire in its own colour, with an edge to it so that a black one is seen on a dark page. `sleeve`: marked with another colour at its end, over the last of `ends`. `flow`: there is current in it. */
export function Wire({ d, tone, thick = 4.4, sleeve, sleeved, flow, dim }: { d: string; tone: Ink; thick?: number; sleeve?: Tone; sleeved?: string; flow?: boolean; dim?: boolean }) {
  return (
    <g opacity={dim ? 0.28 : 1}>
      {flow && <path d={d} className="sh-flow halo" />}
      <path d={d} className="sh-case" strokeWidth={thick + 1.8} />
      <path d={d} className="sh-wire" stroke={inked(tone)} strokeWidth={thick} />
      {tone === 'green' && <path d={d} className="sh-stripe" strokeWidth={thick} strokeLinecap="butt" />}
      {sleeve && sleeved && (
        <>
          <path d={sleeved} className="sh-case" strokeWidth={thick + 4} strokeLinecap="butt" />
          <path d={sleeved} className="sh-wire" stroke={inked(sleeve)} strokeWidth={thick + 2.4} strokeLinecap="butt" />
          {sleeve === 'green' && <path d={sleeved} className="sh-stripe" strokeWidth={thick + 2.4} strokeLinecap="butt" />}
        </>
      )}
      {flow && <path d={d} className="sh-flow" />}
    </g>
  )
}

/** The lead of a tester, which goes to its place as it comes up. */
export function LeadTo({ d, tone }: { d: string; tone: Tone }) {
  return (
    <>
      <path d={d} pathLength={1} className="sh-lead" stroke="var(--case)" strokeWidth={5} />
      <path d={d} pathLength={1} className="sh-lead" stroke={inked(tone)} strokeWidth={3.4} />
    </>
  )
}
export const ink = inked

/** A test probe with its tip at a place, held at a slant: `lean` is how far over its other end is. */
export function Probe({ x, y, lean, tone, up = 44 }: { x: number; y: number; lean: number; tone: Tone; up?: number }) {
  const at = (k: number) => `${x + lean * k} ${y - up * k}`
  return (
    <g className="sh-clip">
      <path d={`M ${at(0)} L ${at(0.4)}`} stroke="var(--case)" strokeWidth={4} strokeLinecap="round" />
      <path d={`M ${at(0)} L ${at(0.4)}`} stroke="#c3cad3" strokeWidth={2.4} strokeLinecap="round" />
      <path d={`M ${at(0.36)} L ${at(1.1)}`} stroke="var(--case)" strokeWidth={11} strokeLinecap="round" />
      <path d={`M ${at(0.36)} L ${at(1.1)}`} stroke={inked(tone)} strokeWidth={9} strokeLinecap="round" />
      <path d={`M ${at(0.42)} l ${-6} ${-2} M ${at(0.42)} l 6 -2`} stroke={inked(tone)} strokeWidth={4} strokeLinecap="round" />
    </g>
  )
}

export function Mark({ x, y, good, r = 9 }: { x: number; y: number; good: boolean; r?: number }) {
  const k = r / 9
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} className="sh-clip">
      <circle r={9} fill={good ? 'var(--good)' : 'var(--wrong)'} />
      <path d={good ? 'M -4 0.4 L -1.2 3.4 L 4.2 -3' : 'M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2'} className="sh-tick" />
    </g>
  )
}

/** As a tester has it: "Over 999 MΩ" is ">999 MΩ". */
const shown = (reads: string) => reads.replace(/^over /i, '>').replace(/^under /i, '<').replace(/^about /i, '≈')

/** A figure as it comes up on a tester: nothing, near it, and then it. */
function useSettled(reads: string): string {
  const still = useContext(Still)
  const end = shown(reads)
  const [now, set] = useState(still ? end : '– – –')
  useEffect(() => {
    if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) return set(end)
    const m = /^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(end)
    const n = m && !/[<>]/.test(m[1]) ? Number(m[2].replace(/,/g, '')) : undefined
    const places = m?.[2].split('.')[1]?.length ?? 0
    const near = n === undefined || !n ? [] : [1.31, 0.9, 1.04].map((k) => `${m![1]}${(n * k).toFixed(places)}${m![3]}`)
    set('– – –')
    const all = [...near, end].map((t, i) => setTimeout(() => set(t), 620 + i * 170))
    return () => all.forEach(clearTimeout)
  }, [end, still])
  return now
}

/** The display of a tester. */
export function Lcd({ x, y, w, h, head, reads, good }: { x: number; y: number; w: number; h: number; head?: string; reads?: string; good?: boolean }) {
  const now = useSettled(reads ?? '')
  const text = reads ? now : ''
  // as big as it goes in
  const size = Math.min(h * 0.46, (w - 14) / (Math.max(5, shown(reads ?? '').length) * 0.62))
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={5} className="sh-lcd" />
      {head && (
        <text x={x + 7} y={y + 13.5} className="sh-on-lcd" style={{ fontSize: Math.min(10.5, (w - 12) / (head.length * 0.56)) }}>
          {head}
        </text>
      )}
      <text x={x + w / 2} y={y + (head ? h * 0.62 : h * 0.5) + size * 0.34} textAnchor="middle" className="sh-on-lcd sh-num" style={{ fontSize: size }}>
        {text}
      </text>
      {good !== undefined && reads && <Mark x={x + w - 3} y={y + h - 3} good={good} r={10} />}
    </g>
  )
}

/** A name in a box, for a thing that something goes to. */
export function Tag({ x, y, w, h = 30, on, tone, children }: { x: number; y: number; w: number; h?: number; on?: boolean; tone?: Tone; children: string }) {
  return (
    <g>
      <rect x={x} y={y - h / 2} width={w} height={h} rx={6} className={`sh-tag ${on ? 'on' : ''}`} />
      {tone && <rect x={x + 5} y={y - h / 2 + 6} width={3.6} height={h - 12} rx={1.8} fill={inked(tone)} />}
      <Words x={x + w / 2 + (tone ? 4 : 0)} y={y} wide={w - (tone ? 20 : 12)} size={10.5} most={2}>
        {children}
      </Words>
    </g>
  )
}

/** Something pointed out, with a line to where it is that starts at the edge of the words. With no `to` it is a name that is on the thing itself. */
export function Call({ x, y, to, wide = 90, at = 'start', on, children }: { x: number; y: number; to?: [number, number]; wide?: number; at?: 'start' | 'middle' | 'end'; on?: boolean; children: string }) {
  const size = on ? 11.5 : 10.5
  const all = lines(children, wide, size)
  const tall = (all.length * size * 1.16) / 2 + 2
  const from = to && (at === 'middle' ? [x, y + (to[1] > y ? tall : -tall)] : [x + (at === 'start' ? -4 : 4), y])
  const w = Math.max(...all.map((t) => t.length)) * size * 0.56 + 12
  return (
    <g>
      {to && from && (
        <>
          <path d={`M ${from[0]} ${from[1]} L ${to[0]} ${to[1]}`} className={on ? 'sh-lit' : 'sh-line'} strokeWidth={on ? 1.8 : 1} opacity={on ? 1 : 0.55} />
          <circle cx={to[0]} cy={to[1]} r={on ? 3.2 : 2.2} fill={on ? 'var(--lit)' : 'var(--ink)'} />
        </>
      )}
      {!to && on && <rect x={x - w / 2} y={y - tall - 2} width={w} height={tall * 2 + 4} rx={7} fill="var(--lit)" />}
      <Words x={x} y={y} wide={wide} at={at} size={size} cls={!to ? (on ? 'sh-on-brass' : '') : on ? '' : 'sh-dim'}>
        {children}
      </Words>
    </g>
  )
}

export const each = (n: number, draw: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => <Fragment key={i}>{draw(i)}</Fragment>)
