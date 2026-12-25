// Works out what a schematic does: which wires are live, which lamps light,
// which contactors pull in, and what trips. Wires are perfect conductors;
// contacts, lamps, loads and coils are resistances, and the whole drawing is
// solved as one network, so anything that can be wired can be tried — a lamp
// in series glows dimly, a missing neutral leaves a line on both sides of a
// lamp, a dead short takes the breaker out.

import { PART_SPEC } from './parts'
import type { Part, Schematic, SimResult, SimState } from './types'

export const U0 = 230
/** The supply's own impedance, Ω: all that limits a dead short. */
const RS = 0.2
/** A closed contact, Ω. */
const RC = 0.01
/** From every joint to neutral, S: what a tester loads the circuit with. */
const LEAK = 1e-7
/** A coil pulls in at this share of the supply, and lets go at the lower one. */
const PICK = 0.6
const DROP = 0.35
/** A breaker goes at once above this many times its rating, and after a while above the lower one. */
const INSTANT = 5
const OVERLOAD = 1.45
const OVERLOAD_MS = 4000
const VALVE_MS = 1500
/** Above this a wire counts as live. */
export const LIVE_V = 50

const key = (part: string, term: string) => `${part}.${term}`

export function freshState(s: Schematic): SimState {
  const pos: Record<string, number> = {}
  for (const p of s.parts) if (p.on) pos[p.id] = 1
  return { pos, active: {}, until: {}, tripped: {} }
}

const copy = (st: SimState): SimState => ({ pos: { ...st.pos }, active: { ...st.active }, until: { ...st.until }, tripped: { ...st.tripped } })

/** Is a contactor or relay with this name pulled in? */
function pulled(s: Schematic, st: SimState, ref: string | undefined): boolean {
  return s.parts.some((p) => p.kind === 'coil' && (p.ref ?? 'K1') === (ref ?? 'K1') && st.active[p.id])
}

/** The pairs of terminals a part joins as it stands. */
export function closedPairs(s: Schematic, st: SimState, p: Part): [string, string][] {
  const on = st.pos[p.id] === 1
  switch (p.kind) {
    case 'mcb':
      return st.tripped[p.id] || on ? [] : [['in', 'out']]
    case 'sw1':
      return on ? [['c', 'l1']] : []
    case 'sw2':
      return [on ? ['c', 'l2'] : ['c', 'l1']]
    case 'swi':
      return on
        ? [
            ['a1', 'b2'],
            ['a2', 'b1'],
          ]
        : [
            ['a1', 'b1'],
            ['a2', 'b2'],
          ]
    case 'pb':
    case 'stat':
      return on ? [['a', 'b']] : []
    case 'pbnc':
    case 'estop':
      return on ? [] : [['a', 'b']]
    case 'cno':
      return pulled(s, st, p.ref) ? [['a', 'b']] : []
    case 'cnc':
      return pulled(s, st, p.ref) ? [] : [['a', 'b']]
    case 'timer':
    case 'pir':
    case 'photo':
    case 'runon':
      return st.active[p.id] ? [['l', 'out']] : []
    case 'valve':
      return st.active[p.id] ? [['c', 'no']] : []
    default:
      return []
  }
}

/** What a part takes from the supply, as resistances between its terminals. */
function burdens(p: Part): [string, string, number][] {
  const r = (w: number) => (U0 * U0) / Math.max(0.05, w)
  switch (p.kind) {
    case 'lamp':
      return [['l', 'n', r(p.watts ?? 10)]]
    case 'load':
      return [['l', 'n', r(p.watts ?? 500)]]
    case 'coil':
      return [['a1', 'a2', r(8)]]
    case 'timer':
    case 'pir':
    case 'photo':
      return [['l', 'n', r(1)]]
    case 'runon':
      return [
        ['l', 'n', r(1)],
        ['sl', 'n', r(0.5)],
      ]
    case 'valve':
      return [['m', 'n', r(6)]]
    default:
      return []
  }
}

class Nets {
  private parent: number[] = []
  private ids = new Map<string, number>()
  of(k: string): number {
    let i = this.ids.get(k)
    if (i === undefined) {
      i = this.parent.length
      this.parent.push(i)
      this.ids.set(k, i)
    }
    return this.find(i)
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]]
      i = this.parent[i]
    }
    return i
  }
  join(a: string, b: string) {
    const x = this.of(a)
    const y = this.of(b)
    if (x !== y) this.parent[x] = y
  }
  keys(): string[] {
    return [...this.ids.keys()]
  }
}

interface Solved {
  /** Volts at every terminal. */
  v: Map<string, number>
  /** Amperes through each closed contact of each part: `part` → the most through any of its contacts. */
  through: Map<string, number>
  /** Taken from each supply, amperes. */
  supplyA: number
  /** Terminals joined to the neutral by wires and closed contacts alone. */
  atNeutral: Set<string>
  /** Terminals joined to the line of a supply by wires and closed contacts alone. */
  atLine: Set<string>
}

/** One pass: every part held as `st` has it, solve the network. */
function network(s: Schematic, st: SimState): Solved {
  const nets = new Nets()
  const hard = new Nets()
  const SRC = '#src'
  const REF = '#ref'
  nets.of(REF)
  nets.of(SRC)
  const supplies = s.parts.filter((p) => p.kind === 'supply')
  for (const p of s.parts) for (const t of PART_SPEC[p.kind]?.terms ?? []) nets.of(key(p.id, t.id))
  for (const w of s.wires) {
    nets.join(key(w.a[0], w.a[1]), key(w.b[0], w.b[1]))
    hard.join(key(w.a[0], w.a[1]), key(w.b[0], w.b[1]))
  }
  for (const p of supplies) {
    nets.join(key(p.id, 'N'), REF)
    hard.join(key(p.id, 'N'), REF)
  }
  // every element as a conductance between two joints
  const els: { a: number; b: number; g: number; part?: string }[] = []
  for (const p of supplies) if (st.pos[p.id] !== 1) els.push({ a: nets.of(SRC), b: nets.of(key(p.id, 'L')), g: 1 / RS })
  for (const p of s.parts) {
    for (const [a, b] of closedPairs(s, st, p)) {
      els.push({ a: nets.of(key(p.id, a)), b: nets.of(key(p.id, b)), g: 1 / RC, part: p.id })
      hard.join(key(p.id, a), key(p.id, b))
    }
    for (const [a, b, r] of burdens(p)) els.push({ a: nets.of(key(p.id, a)), b: nets.of(key(p.id, b)), g: 1 / r })
  }
  const ref = nets.of(REF)
  const src = nets.of(SRC)
  // number the joints whose voltage is not already known
  const index = new Map<number, number>()
  for (const k of nets.keys()) {
    const n = nets.of(k)
    if (n !== ref && n !== src && !index.has(n)) index.set(n, index.size)
  }
  const n = index.size
  const A: number[][] = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i < n; i++) A[i][i] = LEAK
  const fixed = (net: number) => (net === ref ? 0 : net === src ? U0 : undefined)
  for (const e of els) {
    if (e.a === e.b) continue
    const ia = index.get(e.a)
    const ib = index.get(e.b)
    const fa = fixed(e.a)
    const fb = fixed(e.b)
    if (ia !== undefined) {
      A[ia][ia] += e.g
      if (ib !== undefined) A[ia][ib] -= e.g
      else A[ia][n] += e.g * (fb ?? 0)
    }
    if (ib !== undefined) {
      A[ib][ib] += e.g
      if (ia !== undefined) A[ib][ia] -= e.g
      else A[ib][n] += e.g * (fa ?? 0)
    }
  }
  // Gaussian elimination, largest pivot first
  for (let c = 0; c < n; c++) {
    let best = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[best][c])) best = r
    if (best !== c) [A[c], A[best]] = [A[best], A[c]]
    const piv = A[c][c]
    if (Math.abs(piv) < 1e-18) continue
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / piv
      if (f === 0) continue
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let sum = A[r][n]
    for (let k = r + 1; k < n; k++) sum -= A[r][k] * x[k]
    x[r] = Math.abs(A[r][r]) < 1e-18 ? 0 : sum / A[r][r]
  }
  const volt = (net: number) => fixed(net) ?? x[index.get(net)!] ?? 0
  const v = new Map<string, number>()
  for (const k of nets.keys()) if (!k.startsWith('#')) v.set(k, volt(nets.of(k)))
  const through = new Map<string, number>()
  let supplyA = 0
  for (const e of els) {
    const i = Math.abs(volt(e.a) - volt(e.b)) * e.g
    if (e.part) through.set(e.part, Math.max(through.get(e.part) ?? 0, i))
    else if (e.a === src) supplyA += i
  }
  const atNeutral = new Set<string>()
  const atLine = new Set<string>()
  const refHard = hard.of(REF)
  const lineHard = new Set(supplies.map((p) => hard.of(key(p.id, 'L'))))
  for (const k of nets.keys()) {
    if (k.startsWith('#')) continue
    const h = hard.of(k)
    if (h === refHard) atNeutral.add(k)
    if (lineHard.has(h)) atLine.add(k)
  }
  return { v, through, supplyA, atNeutral, atLine }
}

const drop = (sol: Solved, p: Part, a: string, b: string) => Math.abs((sol.v.get(key(p.id, a)) ?? 0) - (sol.v.get(key(p.id, b)) ?? 0))

/**
 * Bring the drawing to rest from where `state` leaves it: coils pull in and let go, breakers trip,
 * timers run out. Nothing here changes `state`; the result carries the new one.
 */
export function solve(s: Schematic, state: SimState, now: number): SimResult {
  const st = copy(state)
  const events: string[] = []
  let short = false
  let chatter = false
  const sig = () => JSON.stringify([Object.keys(st.active).filter((k) => st.active[k]).sort(), Object.keys(st.tripped).filter((k) => st.tripped[k]).sort()])
  const seen = new Set<string>([sig()])
  /** One of a few breakers goes: the smallest, and of two the same the one nearer the load. */
  const trip = (from: Part[], why: string) => {
    const least = Math.min(...from.map((p) => p.rating ?? 6))
    const go = from.filter((p) => (p.rating ?? 6) === least).pop()!
    st.tripped[go.id] = true
    delete st.until[go.id]
    events.push(`${go.label || `The ${go.rating ?? 6} A breaker`} tripped on ${why}`)
  }
  let sol = network(s, st)
  for (let pass = 0; pass < 60; pass++) {
    // 1. anything carrying a fault goes first: the smallest breaker in its way
    const faulted = s.parts.filter((p) => p.kind === 'mcb' && (sol.through.get(p.id) ?? 0) > INSTANT * (p.rating ?? 6))
    if (faulted.length) {
      trip(faulted, 'a short circuit')
      sol = network(s, st)
      continue
    }
    // 2. what every coil, detector and timer should now be doing
    const want: Record<string, boolean> = {}
    /** Breakers that have carried too much for long enough. */
    const spent: Part[] = []
    for (const p of s.parts) {
      const was = !!st.active[p.id]
      switch (p.kind) {
        case 'coil': {
          const d = drop(sol, p, 'a1', 'a2')
          want[p.id] = was ? d >= DROP * U0 : d >= PICK * U0
          break
        }
        case 'timer':
        case 'photo':
          want[p.id] = st.pos[p.id] === 1 && drop(sol, p, 'l', 'n') >= PICK * U0
          break
        case 'pir': {
          const t = st.until[p.id]
          if (t !== undefined && now >= t) delete st.until[p.id]
          want[p.id] = (st.pos[p.id] === 1 || st.until[p.id] !== undefined) && drop(sol, p, 'l', 'n') >= PICK * U0
          break
        }
        case 'runon': {
          const fed = drop(sol, p, 'l', 'n') >= PICK * U0
          const called = drop(sol, p, 'sl', 'n') >= PICK * U0
          const t = st.until[p.id]
          if (called) st.until[p.id] = -1
          else if (t === -1) st.until[p.id] = now + (p.hold ?? 15) * 1000
          else if (t !== undefined && now >= t) delete st.until[p.id]
          const u = st.until[p.id]
          want[p.id] = fed && (called || (u !== undefined && u > now))
          if (!fed) delete st.until[p.id]
          break
        }
        case 'valve': {
          const driven = drop(sol, p, 'm', 'n') >= PICK * U0
          if (!driven) {
            delete st.until[p.id]
            want[p.id] = false
          } else if (was) want[p.id] = true
          else {
            if (st.until[p.id] === undefined) st.until[p.id] = now + VALVE_MS
            want[p.id] = now >= st.until[p.id]
          }
          break
        }
        case 'mcb': {
          // an overload takes a while to trip
          const over = !st.tripped[p.id] && (sol.through.get(p.id) ?? 0) > OVERLOAD * (p.rating ?? 6)
          if (!over) delete st.until[p.id]
          else if (st.until[p.id] === undefined) st.until[p.id] = now + OVERLOAD_MS
          else if (now >= st.until[p.id]) spent.push(p)
          break
        }
      }
    }
    if (spent.length) {
      // with two in line it is the smaller that goes, and that takes the load off the other
      trip(spent, 'overload')
      seen.add(sig())
      sol = network(s, st)
      continue
    }
    const changes = Object.keys(want).filter((id) => want[id] !== !!st.active[id])
    if (!changes.length) break
    // contacts break before they make: everything letting go does so first, then one thing pulls in at a time
    const drops = changes.filter((id) => !want[id])
    if (drops.length) for (const id of drops) delete st.active[id]
    else {
      st.active[changes[0]] = true
      // a valve that has got there has no more time to run. One driven along with it has its own turn next, and does not start again
      if (s.parts.some((p) => p.id === changes[0] && p.kind === 'valve')) delete st.until[changes[0]]
    }
    const next = sig()
    if (seen.has(next)) {
      chatter = true
      events.push('This never settles: a relay is working its own supply, so it would chatter')
      break
    }
    seen.add(next)
    sol = network(s, st)
  }
  if (sol.supplyA > 200) {
    short = true
    events.push('Dead short: line is joined to neutral with no breaker in the way')
  }
  if (!s.parts.some((p) => p.kind === 'supply')) events.push('Nothing is live: there is no supply on the drawing')

  const level: Record<string, number> = {}
  const on: Record<string, boolean> = {}
  let watts = 0
  for (const p of s.parts) {
    if (p.kind === 'lamp' || p.kind === 'load') {
      const d = drop(sol, p, 'l', 'n')
      const share = Math.min(1, (d / U0) ** 2)
      level[p.id] = share < 0.002 ? 0 : share
      on[p.id] = p.kind === 'lamp' ? share > 0.03 : share >= PICK * PICK
      watts += (d * d * (p.watts ?? (p.kind === 'lamp' ? 10 : 500))) / (U0 * U0)
    } else if (p.kind === 'mcb') on[p.id] = !st.tripped[p.id] && st.pos[p.id] !== 1
    else if (p.kind === 'cno' || p.kind === 'cnc') on[p.id] = closedPairs(s, st, p).length > 0
    else if (p.kind === 'pbnc' || p.kind === 'estop') on[p.id] = st.pos[p.id] === 1
    else if (p.kind === 'sw1' || p.kind === 'sw2' || p.kind === 'swi' || p.kind === 'pb' || p.kind === 'stat') on[p.id] = st.pos[p.id] === 1
    else on[p.id] = !!st.active[p.id]
  }
  const live = new Set<string>()
  const neutral = new Set<string>()
  for (const w of s.wires) {
    const k = key(w.a[0], w.a[1])
    if ((sol.v.get(k) ?? 0) >= LIVE_V) live.add(w.id)
    else if (sol.atNeutral.has(k)) neutral.add(w.id)
  }
  const pending = Object.values(st.until).filter((t) => t > now)
  return {
    state: st,
    volts: sol.v,
    level,
    on,
    live,
    neutral,
    watts: short ? 0 : watts,
    amps: short ? sol.supplyA : watts / U0,
    short,
    chatter,
    wake: pending.length ? Math.min(...pending) : undefined,
    events,
  }
}

/** What working a part by hand does to the state. Push buttons take `down` and `up`; everything else a `tap`. */
export function operate(s: Schematic, state: SimState, id: string, now: number, how: 'tap' | 'down' | 'up' = 'tap'): SimState {
  const p = s.parts.find((x) => x.id === id)
  if (!p) return state
  const st = copy(state)
  const flip = () => {
    if (st.pos[id] === 1) delete st.pos[id]
    else st.pos[id] = 1
  }
  switch (p.kind) {
    case 'mcb':
      // a tripped breaker is reset; otherwise it is switched off or on
      if (st.tripped[id]) {
        delete st.tripped[id]
        delete st.pos[id]
      } else flip()
      break
    case 'pb':
    case 'pbnc':
      if (how === 'up') delete st.pos[id]
      else st.pos[id] = 1
      break
    case 'pir':
      st.until[id] = now + (p.hold ?? 10) * 1000
      break
    case 'sw1':
    case 'sw2':
    case 'swi':
    case 'estop':
    case 'timer':
    case 'photo':
    case 'stat':
      flip()
      break
  }
  return st
}

/** Work a part and let the drawing come to rest. A push button is pressed and let go. */
export function press(s: Schematic, state: SimState, id: string, now: number): SimResult {
  const p = s.parts.find((x) => x.id === id)
  if (p && (p.kind === 'pb' || p.kind === 'pbnc')) {
    const held = solve(s, operate(s, state, id, now, 'down'), now)
    const after = solve(s, operate(s, held.state, id, now, 'up'), now)
    return { ...after, events: [...held.events, ...after.events] }
  }
  return solve(s, operate(s, state, id, now), now)
}

/** Volts to neutral at one terminal, as a tester would read it. */
export const voltsAt = (r: SimResult, part: string, term: string): number => r.volts.get(key(part, term)) ?? 0

/** Can this part be worked by hand while the diagram runs? */
export const isHandWorked = (p: Part): boolean => !!PART_SPEC[p.kind]?.hand
