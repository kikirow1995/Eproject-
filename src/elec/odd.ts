// What looks out of place in the figures of a circuit, of a board, of a supply and in the dates of an inspection, whether they
// are on a job or on a certificate: one set of rules for both, so that the same thing is said the same way in each and only has
// to be looked at once. Nothing here is a limit that was missed: those are judged where readings are. It is what a second pair
// of eyes would ask about: a figure with its point in the wrong place, a letter in the wrong box, two that cannot both be so.
// What is not known is left out of what is handed in, and nothing is said about it.

import { breakerBy, deviceBy, lettersOf } from '../certs/device'
import { markOf } from '../model/checked'
import { saidOf } from '../model/supply'
import type { Basis, Ocpd, Supply, SupplyBox } from '../model/types'
import { CABLE_TYPE, CMIN, IR_MIN_MOHM, isOpen, maxZs, OCPD_TYPE, R20, RCD_MAX_MS, RCD_S_MAX_MS, table547, tabulatedIt } from './bs7671'
import { intakeIssues, table548 } from './intake'
import { ringChecks } from './ring'

/** One circuit's figures as plain numbers, however they are kept. Whatever is not known is left out, and never guessed at. */
export interface Line {
  /** Left out where nobody has said whether it is one: a certificate from another app. */
  ring?: boolean
  live?: number
  cpc?: number
  /** Twin and earth: the only cable with a size of earth of its own to go by. */
  te?: boolean
  /** Its fuse or breaker, as it is written down. */
  dev?: { bs: string; type: string; rating?: number; ka?: number }
  /** `shared`: it is the board's main switch, or further back, so it is looked at there and not on every circuit behind it. */
  rcd?: { type: string; idn?: number; rating?: number; delayed?: boolean; shared?: boolean }
  /** Test buttons: true works, false does not, left out where nobody has said. */
  rcdBtn?: boolean
  afddBtn?: boolean
  r1?: number
  rn?: number
  r2?: number
  r1r2?: number
  r2only?: number
  irV?: number
  irLL?: number
  irLE?: number
  zs?: number
  maxZs?: number
  /** The longest it may take to disconnect, s. */
  maxT?: number
  rcdMs?: number
  /** What its board reads, Ω, and the fault current there, kA. */
  zdb?: number
  ipf?: number
  /** It is somebody's home. Left out where nobody has said what the place is. */
  home?: boolean
  /** The supply has an earth electrode and none from the distributor. */
  tt?: boolean
  /** Something is on it that can need a type B RCD: a car charger, an inverter, a drive. Left out where that is not known. */
  dc?: boolean
  /** What R1+R2 comes to from the length drawn. Only for a circuit that is drawn. */
  drawn?: number
}

export interface Odd {
  code: string
  level: 'fail' | 'warn' | 'info'
  /** The box it is about, by the name it has on a schedule. */
  col: string
  text: string
  reg?: string
  /** What it goes by: see checked.ts. */
  mark: Basis
  /** What one press would write in its boxes. */
  fix?: { label: string; to: Record<string, string> }
  /** It follows from the lengths drawn. */
  measured?: boolean
}

/** A figure as it is said: two places where it is small, and none where it is not. */
const n = (x: number): string => String(Number(Math.abs(x) >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)))
const bare = (s: string | undefined) => (s ?? '').trim().toUpperCase().replace(/^(TYPE|CURVE)\s*/, '')
const read = (v: number | undefined): v is number => v !== undefined && !isOpen(v)
const CURVES = ['B', 'C', 'D'] as const
const RCDS = ['AC', 'A', 'F', 'B']
/** The ratings that an RCD is made in, mA. */
const TRIPS = [6, 10, 30, 100, 300, 500, 1000]
const TEST_VOLTS = [100, 250, 500, 1000]
const NAMED = { r1: 'r1', rn: 'rn', r2: 'r2', r1r2: 'R1+R2', r2only: 'R2', zs: 'Zs' }

/** How much less a loop may read further from the supply than nearer to it before one of them is out. The ground round an electrode gives a different answer from one hour to the next. */
export const slack = (ohms: number, tt?: boolean): number => Math.max(0.02, ohms * (tt || ohms >= 10 ? 0.15 : 0.05))

const deviceMark = (x: Line): string => (x.dev ? `${deviceBy(x.dev.bs) ?? x.dev.bs.trim()} ${bare(x.dev.type)}${x.dev.rating ?? ''}` : '')

/**
 * What a reading over its limit went by, for the ones that are judged elsewhere ("Zs", insulation, the RCD's time, polarity
 * and an open circuit): the same on the job and on its certificate, so that one ticked on either is ticked on both.
 */
export function readingMark(code: string, x: Line): Basis {
  const of = (v: number | undefined): Basis => (v === undefined ? {} : { n: [isOpen(v) ? 0 : v] })
  if (code === 'zs' || code === 'zs-rcd') return { ...of(x.zs), of: [deviceMark(x)] }
  if (code === 'irLL' || code === 'irLE') return of(x[code])
  if (code === 'rcd-ms') return of(x.rcdMs)
  return {}
}

/** Everything that looks out of place on one circuit. A job leaves out the ones whose code its own findings have already. */
export function oddReadings(x: Line): Odd[] {
  const out: Odd[] = []
  const add = (code: string, level: Odd['level'], col: string, text: string, mark: Basis, more: Pick<Odd, 'reg' | 'fix' | 'measured'> = {}) => out.push({ code, level, col, text, mark, ...more })
  const d = x.dev
  const kind = d && deviceBy(d.bs)
  const breaker = d && breakerBy(d.bs)
  const typed = bare(d?.type)
  const rt = bare(x.rcd?.type)

  // ── what the devices are marked with ──
  const right = d && lettersOf({ bs: d.bs, type: d.type, rcdType: x.rcd?.type, rating: d.rating, maxZs: x.maxZs })
  const swapped = right?.by === 'swapped'
  if (right)
    add(
      'dev-type', 'warn', 'type',
      `The breaker is down as type ${typed}. That is a type of RCD: a breaker or an RCBO is type B, C or D.${swapped ? ` The RCD is down as type ${rt}, so the two may have been swapped.` : right.by === 'zs' ? ` The maximum Zs beside it, ${n(x.maxZs!)} Ω, is that of a type ${right.to.type}.` : ''}`,
      { of: [typed] },
      { fix: { label: `Make it type ${right.to.type}`, to: right.to } },
    )
  else if (breaker && typed && !/^(N\/?A|LIM|N\/?V|-+)$/.test(typed) && !(CURVES as readonly string[]).includes(typed)) add('dev-type', 'warn', 'type', `“${d!.type.trim()}” is not a type of breaker. They are B, C and D.`, { of: [typed] })
  if (kind === 'BS3871' && typed && !/^[1-4]$/.test(typed)) add('dev-type', 'warn', 'type', `A breaker to BS 3871 is type 1, 2, 3 or 4, not ${d!.type.trim()}.`, { of: [typed] })
  const own = x.rcd && !x.rcd.shared ? x.rcd : undefined
  if (own) {
    const letter = rt.replace(/[^A-Z]/g, '').replace(/^(AC|A|F|B)S$/, '$1')
    if (!rt || /^N\/?A$/.test(rt)) add('rcd-type', 'warn', 'rcdType', 'The type of the RCD is not given. It is on the front of it: AC, A, F or B.', { of: [''] }, { reg: '531.3.3' })
    else if (!/^(LIM|N\/?V)$/.test(rt) && !swapped && !RCDS.includes(letter)) add('rcd-type', 'warn', 'rcdType', `“${own.type.trim()}” is not a type of RCD. They are AC, A, F and B.`, { of: [rt] }, { reg: '531.3.3' })
    else if (letter === 'AC') add('rcd-ac', 'info', 'rcdType', 'A type AC RCD can be blinded by the electronics in most things now. New work needs type A or better.', { of: [rt] }, { reg: '531.3.3' })
    else if (letter === 'B' && !swapped && x.dc === false) add('rcd-b', 'info', 'rcdType', 'A type B RCD is rare outside car chargers and solar. Type B on the front of a breaker is something else.', { of: [rt] })
    if (own.idn !== undefined && !TRIPS.includes(own.idn)) add('rcd-idn', 'warn', 'rcdIdn', `${n(own.idn)} mA is not a usual size of RCD. They are 10, 30, 100, 300 and 500 mA.`, { n: [own.idn] })
    if (kind === 'RCBO' && d?.rating && own.rating && own.rating !== d.rating) add('rcd-rating', 'warn', 'rcdRating', `The RCBO is down as ${n(d.rating)} A in one column and ${n(own.rating)} A in the other. One device has one rating.`, { n: [d.rating, own.rating] })
  }

  // ── the most that its Zs may be ──
  if (d?.rating && x.maxZs && kind && kind !== 'MCCB' && !right && (!OCPD_TYPE[kind].curves || (CURVES as readonly string[]).includes(typed) || /^[1-3]$/.test(typed))) {
    const o: Ocpd = { type: kind, curve: (typed || 'B') as Ocpd['curve'], rating: d.rating, ka: 6 }
    const each = ([0.4, 5] as const).map((t) => maxZs(o, t)).filter((z): z is number => z !== undefined)
    // as the table has it, as a reading on a cold circuit should be, and either of them from before the tables allowed for a low supply
    const ok = each.some((z) => [0.8, 1, 1 / CMIN, 0.8 / CMIN].some((k) => Math.abs(z * k - x.maxZs!) <= Math.max(0.021, x.maxZs! * 0.03)))
    // with an RCD to disconnect it, the limit that is written may be the RCD's
    const byRcd = x.rcd?.idn && [1, 0.8].some((k) => Math.abs((50_000 / x.rcd!.idn!) * k - x.maxZs!) < (50_000 / x.rcd!.idn!) * k * 0.03)
    const it = OCPD_TYPE[kind].curves ? (kind === 'BS3871' ? `a type ${typed} ${n(d.rating)} A breaker to BS 3871` : `a ${typed}${n(d.rating)}`) : `a ${n(d.rating)} A fuse to ${OCPD_TYPE[kind].bs}`
    if (each.length && !ok && !byRcd) add('max-zs', 'warn', 'maxZs', `The maximum Zs is down as ${n(x.maxZs)} Ω. For ${it} it is ${n(each[0])} Ω${each[1] && each[1] !== each[0] ? `, or ${n(each[1])} Ω where it has 5 s` : ''}.`, { n: [x.maxZs], of: [deviceMark(x)] }, { reg: '411.4.4' })
  }
  if (x.tt && x.rcd && x.maxT !== undefined && (x.maxT === 0.4 || x.maxT === 5)) {
    const to = x.maxT === 5 ? '1' : '0.2'
    add('tt-time', 'info', 'maxT', `On a TT supply this circuit has ${to} s to disconnect, not ${x.maxT} s, unless its fuse or breaker does it by itself and everything is bonded.`, { n: [x.maxT] }, { reg: x.maxT === 5 ? '411.3.2.4' : 'Table 41.1', fix: { label: `Make it ${to} s`, to: { maxT: to } } })
  }
  if (d?.ka && x.ipf && x.ipf > d.ka) {
    const allowed = x.home !== false && x.ipf <= 16
    add('ka', allowed ? 'info' : 'warn', 'ka', `The fault current at the board is ${n(x.ipf)} kA, and this device is marked for ${n(d.ka)} kA.${allowed ? ' In a consumer unit to BS EN 61439-3 that is allowed up to 16 kA behind the supplier’s fuse.' : ''}`, { n: [x.ipf, d.ka] }, { reg: '434.5.1' })
  }

  // ── its cable ──
  if (x.live && x.cpc && x.cpc > x.live) add('cpc-big', 'warn', 'cpc', `The earth is ${n(x.cpc)} mm² and the live conductors are ${n(x.live)} mm². Check they are not swapped.`, { n: [x.cpc, x.live] }, { fix: { label: 'Swap them', to: { live: n(x.cpc), cpc: n(x.live) } } })
  if (x.ring && x.live && x.live < 2.5) add('cable', 'warn', 'live', `A ring in ${n(x.live)} mm². It needs at least 2.5 mm².`, { n: [x.live] }, { reg: '433.1.204' })
  else if (!x.ring && x.te && x.live && d?.rating) {
    const it = tabulatedIt('te', 'C', x.live, 1)
    if (it && d.rating > it) {
      const mark = { n: [x.live, d.rating] }
      if (x.ring === undefined && x.live === 2.5 && (d.rating === 30 || d.rating === 32)) add('cable', 'warn', 'live', `2.5 mm² behind a ${n(d.rating)} A device: if this is a ring, r1, rn and r2 are missing. If it is not, the cable is too small.`, mark, { reg: '433.1.1' })
      else add('cable', 'warn', 'live', `${n(x.live)} mm² twin and earth carries ${n(it)} A at the very best, and it is behind a ${n(d.rating)} A device.`, mark, { reg: '433.1.1' })
    }
  }
  if (x.ring && d?.rating && d.rating !== 30 && d.rating !== 32) add('ring-dev', 'warn', 'rating', `A ring behind a ${n(d.rating)} A device. It should be 30 A or 32 A.`, { n: [d.rating] }, { reg: '433.1.204' })

  // ── the ring ──
  if (x.ring && read(x.r1) && read(x.rn)) {
    const [live, cpc] = [x.live ?? 2.5, x.cpc ?? 1.5]
    for (const c of ringChecks({ r1: x.r1, rn: x.rn, r2: x.r2 }, live, cpc)) if (c.level === 'warn') add(c.code, 'warn', c.code === 'ring-ratio' ? 'r2' : 'rn', c.text, { n: c.code === 'ring-ratio' ? [x.r1, x.r2!] : [x.r1, x.rn] })
    const m = (x.r1 * 1000) / (R20[live] ?? R20[2.5])
    if (m > 150) add('ring-long', 'warn', 'r1', `r1 of ${n(x.r1)} Ω is about ${Math.round(m)} m of ${n(live)} mm² cable. Check where the point goes.`, { n: [x.r1] })
    else if (x.r1 > 0 && m < 8) add('ring-short', 'info', 'r1', `r1 of ${n(x.r1)} Ω is only about ${Math.round(m)} m of cable. Check where the point goes.`, { n: [x.r1] })
    if (read(x.r2) && read(x.r1r2)) {
      const q = (x.r1 + x.r2) / 4
      if (x.r1r2 < q * 0.75 - 0.03) add('ring-quarter', 'warn', 'r1r2', `R1+R2 ${n(x.r1r2)} Ω is well under a quarter of r1 and r2 together (${n(q)} Ω), which is about what a ring gives at every point.`, { n: [x.r1r2, q] })
      else if (x.r1r2 > q * 2 + 0.2) add('ring-quarter', 'warn', 'r1r2', `R1+R2 ${n(x.r1r2)} Ω is a good deal more than a quarter of r1 and r2 together (${n(q)} Ω). A long spur would do it, or a break in the ring.`, { n: [x.r1r2, q] })
    }
  }

  // ── the earth loop ──
  const { zdb } = x
  if (read(x.zs) && x.zs > 0 && read(zdb) && zdb > 0) {
    const sum = read(x.r1r2) ? zdb + x.r1r2 : undefined
    if (x.zs < zdb - slack(zdb, x.tt)) add('zs-under', 'warn', 'zs', `Zs ${n(x.zs)} Ω is less than the ${n(zdb)} Ω at the board. One of them is probably mistyped, unless there is another way to earth.`, { n: [x.zs, zdb] })
    else if (sum !== undefined && x.zs > sum * 1.25 + 0.1) add('zs-over', 'warn', 'zs', `Zs ${n(x.zs)} Ω is well above Zdb and R1+R2 together (${n(zdb)} + ${n(x.r1r2!)} = ${n(sum)} Ω). Check all three.`, { n: [x.zs, sum] })
    else if (sum !== undefined && x.zs < sum * 0.75 - 0.05) add('zs-less', 'info', 'zs', `Zs ${n(x.zs)} Ω is well under Zdb and R1+R2 together (${n(zdb)} + ${n(x.r1r2!)} = ${n(sum)} Ω). Pipes or steel in contact would do that.`, { n: [x.zs, sum] })
  }
  // said once, however many of them there are
  const none = (['r1', 'rn', 'r2', 'r1r2', 'r2only', 'zs'] as const).filter((k) => x[k] === 0)
  if (none.length) add('zero', 'warn', none[0], `${none.map((k) => NAMED[k]).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${none.length > 1 ? 'are' : 'is'} down as 0. Every cable reads something.`, { of: none })
  if (read(x.r2only) && read(x.r1r2) && x.r1r2 > 0 && x.r2only > x.r1r2 + 0.02) add('r2-over', 'warn', 'r2only', `R2 by itself (${n(x.r2only)} Ω) cannot be more than R1+R2 (${n(x.r1r2)} Ω).`, { n: [x.r2only, x.r1r2] })
  if (!x.ring && read(x.r1r2) && x.live && R20[x.live]) {
    const m = (x.r1r2 * 1000) / (R20[x.live] + (R20[x.cpc ?? x.live] ?? R20[x.live]))
    if (m > 200) add('r1r2-long', 'warn', 'r1r2', `R1+R2 of ${n(x.r1r2)} Ω is about ${Math.round(m)} m of this cable. Check where the point goes: ${n(x.r1r2 / 10)} Ω would be ${Math.round(m / 10)} m.`, { n: [x.r1r2] })
    else if (x.drawn !== undefined && x.drawn > 0.15 && x.r1r2 > 0 && x.r1r2 < x.drawn * 0.4)
      add('r1r2-low', 'info', 'r1r2', `R1+R2 ${n(x.r1r2)} Ω is far less than the ${n(x.drawn)} Ω that the drawn length gives. Check where the point goes, or whether it was read at the far end.`, { n: [x.r1r2, x.drawn] }, { measured: true })
  }

  // ── insulation ──
  const { irLL: ll, irLE: le } = x
  let lows = false
  for (const [k, v, between] of [['irLL', ll, 'live to live'], ['irLE', le, 'live to earth']] as const)
    if (v !== undefined && v >= IR_MIN_MOHM && v < 2) {
      lows = true
      add(k, 'warn', k, `Insulation of ${n(v)} MΩ ${between} is over the ${IR_MIN_MOHM} MΩ limit, but low for a sound circuit. Find out why.`, readingMark(k, x), { reg: '643.3.2' })
    }
  if (!lows && ll !== undefined && le !== undefined && Math.min(ll, le) >= 2 && Math.min(ll, le) < 100 && Math.max(ll, le) / Math.min(ll, le) >= 20)
    add('ir-apart', 'info', ll < le ? 'irLL' : 'irLE', `Insulation reads ${n(ll)} MΩ between live conductors and ${n(le)} MΩ to earth. ${ll < le ? 'Something may still be plugged in or switched on.' : 'Look for damp or a nicked cable to earth.'}`, { n: [ll, le] })
  if (x.irV !== undefined && !TEST_VOLTS.includes(x.irV)) add('ir-volts', 'warn', 'irV', `${n(x.irV)} V is not a setting that insulation is tested at. It is 500 V as a rule, or 250 V.`, { n: [x.irV] }, { reg: '643.3.2' })

  // ── what trips it ──
  if (x.rcdBtn === false) add('rcd-btn', 'fail', 'rcdBtn', 'The test button of the RCD is down as not working.', {})
  else if (x.rcdBtn === undefined && own && read(x.rcdMs)) add('rcd-btn', 'info', 'rcdBtn', `The RCD has a time of ${n(x.rcdMs)} ms, but its test button is not ticked. Press it, and tick it.`, {})
  if (x.afddBtn === false) add('afdd-btn', 'fail', 'afdd', 'The test button of the AFDD is down as not working.', {})
  if (x.rcdMs !== undefined && !x.rcd) add('rcd-none', 'warn', 'rcdMs', `There is an RCD time${isOpen(x.rcdMs) ? '' : ` of ${n(x.rcdMs)} ms`}, but no RCD is given for the circuit.`, {})
  if (x.rcdMs !== undefined && x.rcd) {
    const most = x.rcd.delayed ? RCD_S_MAX_MS : RCD_MAX_MS
    const mark = { n: [x.rcdMs] }
    if (x.rcdMs < 5) add('rcd-quick', 'warn', 'rcdMs', `The RCD is down as tripping in ${n(x.rcdMs)} ms. That is quicker than one can: test it again.`, mark)
    else if (x.rcd.delayed && x.rcdMs < 130) add('rcd-s', 'warn', 'rcdMs', `A time-delayed RCD should hold for at least 130 ms, and this one went in ${n(x.rcdMs)} ms.`, mark)
    else if (x.rcdMs > most * 0.8 && x.rcdMs <= most) add('rcd-slow', 'info', 'rcdMs', `The RCD took ${n(x.rcdMs)} ms. It is inside the limit, but slow for one: work the test button a few times and test again.`, mark)
  }
  return out
}

/** A line of a board, with what it goes by there. `id`: what it is, whatever its number: the circuit of a job. */
export interface Lined {
  no: string
  x: Line
  id?: string
  spare?: boolean
}
/** `lines`: which of them it is about, by their places in the list. */
export type OddLines = Odd & { lines: number[] }
/** What only shows with the lines of one board side by side. `better`: the codes of a line that this says once for all of them. */
export function oddBoard(lines: readonly Lined[], zdb: number | undefined): { odd: OddLines[]; better: Map<number, ReadonlySet<string>> } {
  const odd: OddLines[] = []
  const better = new Map<number, ReadonlySet<string>>()
  const on = lines.map((l, i) => ({ ...l, i })).filter((l) => !l.spare)
  const them = (l: readonly Lined[]) => l.map((x) => x.id ?? x.no)
  // what is left of each Zs once its own R1+R2 is taken off is the board's, on every one of them
  const back = on.flatMap((l) => (read(l.x.zs) && read(l.x.r1r2) && l.x.zs > l.x.r1r2 ? [{ l, d: l.x.zs - l.x.r1r2 }] : []))
  if (read(zdb) && back.length >= 3) {
    const mid = [...back].sort((a, b) => a.d - b.d)[Math.floor(back.length / 2)].d
    const same = back.filter((b) => Math.abs(b.d - mid) <= Math.max(0.03, mid * 0.05))
    if (same.length >= 3 && same.length >= back.length * 0.6 && Math.abs(mid - zdb) > Math.max(0.05, zdb * 0.3)) {
      odd.push({ code: 'zdb-apart', level: 'warn', col: 'zdb', text: `On ${same.length} circuits Zs less R1+R2 comes to ${n(mid)} Ω, and Zdb is down as ${n(zdb)} Ω. One or the other is out.`, mark: { n: [mid, zdb] }, lines: same.map((b) => b.l.i) })
      for (const b of same) better.set(b.l.i, new Set(['zs-over', 'zs-less', 'zs-under']))
    }
  }
  const alike = new Map<string, typeof on>()
  for (const l of on) if (read(l.x.r1r2) && read(l.x.zs) && l.x.zs > 0) alike.set(`${n(l.x.r1r2)} and ${n(l.x.zs)}`, [...(alike.get(`${n(l.x.r1r2)} and ${n(l.x.zs)}`) ?? []), l])
  for (const [k, l] of alike) if (l.length >= 4) odd.push({ code: 'copied', level: 'info', col: 'zs', text: `Circuits ${l.slice(0, -1).map((x) => x.no).join(', ')} and ${l.at(-1)!.no} all have the same R1+R2 and the same Zs (${k} Ω). Check that each was tested.`, mark: { of: them(l) }, lines: l.map((x) => x.i) })
  const nos = new Map<string, typeof on>()
  for (const l of on) if (l.no.trim()) nos.set(l.no.trim(), [...(nos.get(l.no.trim()) ?? []), l])
  for (const [k, l] of nos) if (l.length > 1) odd.push({ code: 'twice', level: 'info', col: 'no', text: `${l.length} circuits are down as number ${k}.`, mark: { of: [`${k} × ${l.length}`] }, lines: l.map((x) => x.i) })
  return { odd, better }
}

/** What is said about the supply. As on a certificate: nothing in a box, and it is left out. */
export interface SupplySays {
  /** "TN-S", "TN-C-S (PME)", "TT" … */
  earthing: string
  ze?: number
  ipf?: number
  u0?: number
  /** What the earth electrode reads, Ω. */
  ra?: number
  tails?: number
  earthCsa?: number
  bondCsa?: number
  fuse?: number
  demand?: number
}
/** Something about the supply, or a date. `field`: the box, by the name it has on a certificate. */
export interface OddBox {
  code: string
  level: 'warn' | 'info'
  field: string
  text: string
  reg?: string
  mark: Basis
}

/** The supply, for a job and for a certificate alike. */
export function supplyOdd(x: SupplySays): OddBox[] {
  const out: OddBox[] = []
  const say = (code: string, level: OddBox['level'], field: string, text: string, mark: Basis, reg?: string) => out.push({ code, level, field, text, mark, ...(reg ? { reg } : {}) })
  const { earthing: e, ze } = x
  const u0 = x.u0 ?? 230
  const tt = e === 'TT'
  if (ze === 0) say('ze-zero', 'warn', 'ze', 'Ze is down as 0. Every supply reads something.', {})
  if (read(ze) && ze > 0 && e) {
    const most = e.startsWith('TN-C-S') ? 0.35 : e === 'TN-S' ? 0.8 : undefined
    const mark = { n: [ze], of: [e] }
    if (most !== undefined && ze > most + 0.005) say('ze-high', 'warn', 'ze', `Ze ${n(ze)} Ω is more than the ${most} Ω that a ${e} supply should come to. Tell the distributor if it reads that again.`, mark)
    if (tt && ze < 1) say('ze-low', 'warn', 'ze', `Ze ${n(ze)} Ω is very low for an earth electrode. Check that the supplier’s earth or a bonded pipe was off for the test, or that it really is TT.`, mark)
    if (tt && ze > 200) say('ze-high', 'warn', 'ze', `Ze ${n(ze)} Ω: an electrode over 200 Ω may not stay steady as the ground dries.`, mark, '411.5.3')
    if (tt && ze >= 1 && read(x.ra) && Math.abs(x.ra - ze) > Math.max(5, x.ra * 0.3)) say('ze-ra', 'info', 'ze', `Ze is down as ${n(ze)} Ω and the electrode as ${n(x.ra)} Ω. On an electrode of its own the two come to much the same.`, { n: [ze, x.ra] })
  }
  if (x.ipf !== undefined) {
    const least = read(ze) && ze > 0 ? u0 / ze / 1000 : undefined
    const mark = { n: [x.ipf] }
    if (x.ipf > 25) say('ipf', 'warn', 'ipf', `Ipf is down as ${n(x.ipf)} kA. That is more than most supplies can give: check it was not typed in amps.`, mark)
    else if (tt && x.ipf > 0 && x.ipf < 0.25) say('ipf', 'warn', 'ipf', `Ipf is down as ${n(x.ipf)} kA. On a TT supply that is the fault to earth. Between line and neutral it is far more, and it is the higher one that goes down.`, mark)
    else if (!tt && least !== undefined && x.ipf < least * 0.8 - 0.05) say('ipf', 'warn', 'ipf', `Ipf ${n(x.ipf)} kA is less than Ze by itself would let through (${n(u0)} V ÷ ${n(ze!)} Ω is ${n(least)} kA). It is the higher of the two readings that goes down.`, { n: [x.ipf, least] })
  }
  const theirs = e.startsWith('TN')
  const made = (c: number) => CABLE_TYPE.singles70.sizes.find((q) => q >= c - 1e-6) ?? c
  if (x.tails && theirs && x.earthCsa && x.earthCsa < made(table547(x.tails))) say('earth', 'warn', 'earthCsa', `The earthing conductor is ${n(x.earthCsa)} mm². With ${n(x.tails)} mm² tails Table 54.7 asks for ${n(made(table547(x.tails)))} mm², unless a smaller one has been worked out.`, { n: [x.earthCsa, x.tails] }, '543.1.1')
  if (x.bondCsa && e === 'TN-C-S (PME)' && x.bondCsa < table548(x.tails ?? 0)) say('bond', 'warn', 'bondCsa', `The main bonding is ${n(x.bondCsa)} mm². On a PME supply Table 54.8 asks for at least ${table548(x.tails ?? 0)} mm².`, { n: [x.bondCsa] }, '544.1.1')
  if (x.demand && x.fuse && x.demand > x.fuse) say('demand', 'warn', 'maxDemand', `The maximum demand is down as ${n(x.demand)} A, and the supply fuse is ${n(x.fuse)} A.`, { n: [x.demand, x.fuse] })
  return out
}

/**
 * What there is to say of the supply of a job, by what somebody has put in for it, with the name that each of them goes by there.
 * A certificate that has the very same figure goes by that name too, so that it is looked at once.
 */
export function supplyOnJob(s: Supply): (OddBox & { key: string })[] {
  const put = <T>(k: SupplyBox, v: T): T | undefined => (saidOf(s, k) ? v : undefined)
  const rod = s.earthing === 'TT' && s.electrodeRa ? s.electrodeRa : undefined
  const high = rod !== undefined && rod > 200
  const sizes = intakeIssues(s).flatMap((x): OddBox[] => (x.code === 'earth' || x.code === 'bond' ? [{ code: x.code, level: 'warn', field: `${x.code}Csa`, text: x.text, reg: x.reg, mark: markOf(x) }] : []))
  const electrode: OddBox[] = high ? [{ code: 'ra-high', level: 'warn', field: 'electrodeRa', text: `The earth electrode is ${n(rod)} Ω. Over 200 Ω it may not stay steady as the ground dries out: test it again, or add to it.`, reg: '411.5.3', mark: { n: [rod] } }] : []
  // of an electrode that is over 200 Ω, that is all there is to say
  const read = supplyOdd({ earthing: put('earthing', s.earthing) ?? '', ze: put('ze', s.ze), ipf: put('pfc', s.pfc), u0: s.u0, ra: rod }).filter((x) => !(high && x.code === 'ze-high'))
  return [...sizes, ...electrode, ...read].map((x) => ({ ...x, key: `s:${ON_JOB[x.code] ?? x.code}` }))
}
/** What goes by another name on a job. */
const ON_JOB: Record<string, string> = { 'ze-zero': 'ze-low', 'ra-high': 'tt' }

/** The dates on one, each as yyyy-mm-dd. */
export interface Dates {
  from?: string
  /** The day the testing ended. */
  to?: string
  next?: string
  signed?: { who: string; at: string; /** Its box. */ field?: string }[]
  /** It is somebody's home. Left out where nobody has said what the place is. */
  home?: boolean
  /** What it was: an inspection, where nothing else is said. */
  what?: 'inspection' | 'service' | 'test' | 'visit' | 'work'
  /** The most years there usually are to the next one. Left out: `usualMost`. */
  most?: number
  /** And the least. */
  least?: number
}
const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
/** So many years as they are said, in months where it is not much more than one. */
const howLong = (y: number): string => (y < 1.45 ? `${Math.max(1, Math.round(y * 12))} month${Math.round(y * 12) > 1 ? 's' : ''}` : `${Math.round(y)} years`)
/** The most years there usually are to the next inspection, and that in words. What nobody has said anything about may well be a home. */
export const usualMost = (home: boolean | undefined): [years: number, words: string] =>
  home === false ? [5, 'Five years is the usual most here.'] : [10, `Ten years is the usual most for a home that its owner lives in, and five for ${home ? 'one that is let' : 'most other places'}.`]
/** What the dates on a certificate should do. */
export function dateOdd(x: Dates): OddBox[] {
  const out: OddBox[] = []
  const years = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 31557600000
  const end = x.to ?? x.from
  const what = x.what ?? 'inspection'
  if (end && x.next) {
    const y = years(end, x.next)
    const [usual, words] = usualMost(x.home)
    const most = x.most ?? usual
    const mark = { of: [x.next] }
    if (y <= 0) out.push({ code: 'next', level: 'warn', field: 'next', text: `The next ${what} is not after this one.`, mark })
    else if (y > most + 0.05) out.push({ code: 'next', level: 'info', field: 'next', text: `The next ${what} is ${howLong(y)} away. ${x.most !== undefined ? `${howLong(most).replace(/^\d+/, (d) => COUNT[Number(d)] ?? d)} is the usual most.` : words}`, mark })
    else if (y < (x.least ?? 0.24)) out.push({ code: 'next', level: 'info', field: 'next', text: `The next ${what} is less than three months away. Check the year.`, mark })
  }
  for (const s of x.signed ?? []) if (end && s.at < end) out.push({ code: 'signed', level: 'warn', field: s.field ?? s.who, text: `${s.who} is dated before the ${what}${what === 'work' ? ' was finished' : ''}.`, mark: { of: [s.at] } })
  if (x.from && x.to && years(x.from, x.to) > 0.25) out.push({ code: 'long', level: 'info', field: 'to', text: `The ${what} is down as lasting more than three months. Check the dates.`, mark: { of: [x.from, x.to] } })
  return out
}
