// Ring final circuits. What a ring reads end to end, at its sockets and at the
// end of a spur, from the length of cable in it or from r1, rn and r2 as they
// were read: the same sums whether it is drawn, typed in, or neither.

import { R20, isOpen } from './bs7671'

/** Design current of a ring: 20 A at its furthest socket with the rest spread round it (IET On-Site Guide), so 26 A behind a 32 A device. */
export const ringLoad = (In: number): number => (In > 20 ? 20 + (In - 20) / 2 : In)

/** The most an unfused spur is taken to carry: a double socket is rated at 20 A in all. */
export const SPUR_A = 20
/** What one point on a spur can draw, A. */
export const spurDraw = (kind: string): number => (kind === 'socket2' || kind === 'socket-usb' || kind === 'socket-out' ? SPUR_A : 13)

export interface RingSum {
  /** End to end, Ω. */
  r1: number
  rn: number
  r2: number
  /** At every socket on the ring once the ends are joined across: line to neutral, and line to earth. The second is its R1+R2. */
  ln: number
  le: number
  /** The same at the end of the longest spur. No spur: as on the ring. */
  spurLn: number
  spurLe: number
}

/** What there is of cable: metres of spur, and the resistance of its conductors, mΩ/m. */
interface Spur {
  m: number
  r1m: number
  r2m: number
}

/** The sockets' readings from the three taken end to end. A quarter of the two in series, because every socket is fed both ways round. */
export function ringSum(t: { r1: number; rn: number; r2: number }, spur?: Spur): RingSum {
  const ln = (t.r1 + t.rn) / 4
  const le = (t.r1 + t.r2) / 4
  return { ...t, ln, le, spurLn: ln + (spur ? (spur.m * 2 * spur.r1m) / 1000 : 0), spurLe: le + (spur ? (spur.m * (spur.r1m + spur.r2m)) / 1000 : 0) }
}

/** The same from the metres of cable all the way round, for the sizes it is in. `at`: how much more it reads than at 20 °C. */
export function ringOf(loop: number, csa: number, cpc: number, spur = 0, at = 1): RingSum {
  const r1m = (R20[csa] ?? 0) * at
  const r2m = (R20[cpc] ?? 0) * at
  const r1 = (loop * r1m) / 1000
  return ringSum({ r1, rn: r1, r2: (loop * r2m) / 1000 }, { m: spur, r1m, r2m })
}

export interface RingCheck {
  code: string
  level: 'pass' | 'warn' | 'fail'
  text: string
}

const n2 = (x: number) => x.toFixed(2)
/** Whether r1 and rn are further apart than the 0.05 Ω they should agree within. */
export const ringApart = (r1: number, rn: number): boolean => Math.abs(r1 - rn) > 0.0505

/** What r1, rn and r2 say about a ring wired in this size of cable. Nothing until there are two to compare. */
export function ringChecks(t: { r1?: number; rn?: number; r2?: number }, csa: number, cpc: number): RingCheck[] {
  const out: RingCheck[] = []
  if (t.r1 === undefined || t.rn === undefined) return out
  if (isOpen(t.r1)) out.push({ code: 'ring-line', level: 'fail', text: 'Line conductor ring is open circuit.' })
  if (isOpen(t.rn)) out.push({ code: 'ring-neutral', level: 'fail', text: 'Neutral conductor ring is open circuit.' })
  if (isOpen(t.r2)) out.push({ code: 'ring-earth', level: 'fail', text: 'Protective conductor ring is open circuit.' })
  if (out.length) return out
  if (ringApart(t.r1, t.rn)) out.push({ code: 'ring-differ', level: 'warn', text: `r1 and rn differ by ${n2(Math.abs(t.r1 - t.rn))} Ω (should be within 0.05 Ω) — check for a loose connection or interconnection.` })
  else out.push({ code: 'ring-agree', level: 'pass', text: 'r1 and rn agree within 0.05 Ω.' })
  const r1m = R20[csa] ?? 0
  if (t.r2 !== undefined && r1m > 0) {
    const ratio = (R20[cpc] ?? 0) / r1m
    const expR2 = t.r1 * ratio
    if (Math.abs(t.r2 - expR2) > Math.max(0.05, expR2 * 0.15)) out.push({ code: 'ring-ratio', level: 'warn', text: `r2 ${n2(t.r2)} Ω is not ${n2(ratio)} × r1 (expected about ${n2(expR2)} Ω for ${csa}/${cpc} mm²).` })
    else out.push({ code: 'ring-ratio-ok', level: 'pass', text: `r2 is in proportion to r1 for ${csa}/${cpc} mm² cable (× ${n2(ratio)}).` })
    const s = ringSum({ r1: t.r1, rn: t.rn, r2: t.r2 })
    out.push({ code: 'ring-expect', level: 'pass', text: `Expect about ${n2(s.ln)} Ω L–N and ${n2(s.le)} Ω L–cpc at every socket with the ends cross-connected.` })
  }
  return out
}

/** R1+R2 at the sockets of a ring from r1 and r2 as they were read, to two places as it would be written down. Undefined where either is missing or open. */
export function ringR1R2(r1: number | undefined, r2: number | undefined): number | undefined {
  if (r1 === undefined || r2 === undefined || isOpen(r1) || isOpen(r2) || !(r1 + r2 > 0)) return undefined
  return Math.round(((r1 + r2) / 4) * 100) / 100
}
