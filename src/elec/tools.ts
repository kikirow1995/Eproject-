// The sums behind the calculators that are not about one circuit on its board (calc.ts does those): loads, fault current along
// a cable, maximum demand, motors, conduit, earth rods, drivers and batteries. Each says where its rule is from. What the book
// gives for something else, or what is not certain, is left out rather than guessed at.

import { R20 } from './bs7671'

// ───────────────────────── Loads ─────────────────────────

/** Amps for so many kilowatts, in each phase where the load is spread over three. */
export const ampsFor = (kw: number, u0: number, pf = 1, three = false): number => (kw * 1000) / ((three ? 3 : 1) * u0 * (pf || 1))
/** And back again. */
export const kwFor = (amps: number, u0: number, pf = 1, three = false): number => (amps * (three ? 3 : 1) * u0 * (pf || 1)) / 1000

// ───────────────────────── Fault current ─────────────────────────

/**
 * Fault current at the far end of a cable, kA, from what it is at the near end. Both conductors of a single-phase fault are in
 * its way, and one of a three-phase one. The cable is taken cold, as it is when a fault starts: that is when most flows.
 */
export function faultAlong(kA: number, metres: number, csa: number, phases: 1 | 3, u0: number): number {
  return kA > 0 ? u0 / (u0 / kA + (phases === 3 ? 1 : 2) * metres * (R20[csa] ?? 0)) : 0
}

/** What the supply can put into a fault, kA, going by Ze alone. Between three phases it is taken as twice that (On-Site Guide). */
export const faultFromZe = (ze: number, u0: number, phases: 1 | 3): number => (ze > 0 ? ((phases === 3 ? 2 : 1) * u0) / ze / 1000 : 0)

// ───────────────────────── Maximum demand ─────────────────────────

/** The sorts of load there is a rule for. */
export type LoadSort = 'lighting' | 'sockets' | 'cooking' | 'shower' | 'power' | 'motor' | 'full'
export type Premises = 'home' | 'shop'

interface Allowance {
  /** The share of the largest, of the next, and so on: the last one goes for all the rest. */
  of: readonly number[]
  /** So many amps of the whole lot count in full, before the share begins. */
  first?: number
}

/** What is allowed for not everything being on at once: On-Site Guide, Appendix A, for one home and for a small shop or office. */
export const ALLOWED: Record<Premises, Partial<Record<LoadSort, Allowance>>> = {
  home: {
    lighting: { of: [0.66] },
    sockets: { of: [1, 0.4] },
    cooking: { of: [0.3], first: 10 },
    shower: { of: [1, 1, 0.25] },
    power: { of: [0.5], first: 10 },
    full: { of: [1] },
  },
  shop: {
    lighting: { of: [0.9] },
    sockets: { of: [1, 0.5] },
    cooking: { of: [1, 0.8, 0.6] },
    shower: { of: [1, 1, 0.25] },
    power: { of: [1, 0.75] },
    motor: { of: [1, 0.8, 0.6] },
    full: { of: [1] },
  },
}
/** What a socket on the cooker's switch adds in a home, A. */
export const COOKER_SOCKET = 5

const allowed = (sort: LoadSort, where: Premises): Allowance => ALLOWED[where][sort] ?? { of: [1] }

/** The share of a load that counts, going by how many of its sort are larger: 0 for the largest. */
export function shareOf(sort: LoadSort, larger = 0, where: Premises = 'home'): number {
  const { of } = allowed(sort, where)
  return of[Math.min(larger, of.length - 1)]
}

/** What loads of one sort come to between them once that is allowed for, A. */
export function afterDiversity(sort: LoadSort, amps: readonly number[], where: Premises = 'home'): number {
  const { first } = allowed(sort, where)
  if (first === undefined) return [...amps].sort((x, y) => y - x).reduce((t, x, i) => t + x * shareOf(sort, i, where), 0)
  const all = amps.reduce((t, x) => t + x, 0)
  return Math.min(all, first) + Math.max(0, all - first) * shareOf(sort, 0, where)
}

const pc = (n: number) => (n === 1 ? 'in full' : `at ${Math.round(n * 100)} %`)
/** The same rule in words. */
export function allowedText(sort: LoadSort, where: Premises = 'home'): string {
  const a = allowed(sort, where)
  if (a.first !== undefined) return `the first ${a.first} A in full, the rest ${pc(a.of[0])}`
  if (a.of.length === 1) return `all ${pc(a.of[0])}`
  const [one, two, more] = a.of
  if (more === undefined) return `the largest ${pc(one)}, the rest ${pc(two)}`
  return one === two ? `the two largest ${pc(one)}, the rest ${pc(more)}` : `the largest ${pc(one)}, the next ${pc(two)}, the rest ${pc(more)}`
}

export interface LoadLine {
  sort: LoadSort
  /** What one of them draws, A. */
  amps: number
  n: number
  /** Cookers: there is a socket on the switch. */
  socket?: boolean
}
export interface DemandSum {
  /** With everything on, and with diversity, A. */
  all: number
  after: number
  rows: { sort: LoadSort; all: number; after: number }[]
}

/** Each sort of load has its own allowance, so the lines of one sort are taken together, whatever order they were put in. */
export function demandSum(lines: readonly LoadLine[], where: Premises): DemandSum {
  const by = new Map<LoadSort, number[]>()
  let sockets = 0
  for (const x of lines) {
    const each = by.get(x.sort) ?? []
    for (let i = 0; i < x.n; i++) each.push(x.amps)
    by.set(x.sort, each)
    if (x.sort === 'cooking' && x.socket && where === 'home') sockets += x.n * COOKER_SOCKET
  }
  const rows = [...by].filter(([, amps]) => amps.length).map(([sort, amps]) => ({ sort, all: amps.reduce((t, x) => t + x, 0), after: afterDiversity(sort, amps, where) + (sort === 'cooking' ? sockets : 0) }))
  return { all: rows.reduce((t, x) => t + x.all, 0), after: rows.reduce((t, x) => t + x.after, 0), rows }
}

// ───────────────────────── Motors, and what a breaker lets start ─────────────────────────

/** Full-load amps of a motor from what it gives out at its shaft, which is what its plate says: it takes more than that in. */
export const motorAmps = (kw: number, u0: number, eff: number, pf: number, three: boolean): number => ampsFor(kw / (eff || 1), u0, pf, three)

export type Curve = 'B' | 'C' | 'D'
/** Where a breaker trips at once, in times its rating: below the first it does not, above the second it has to (BS EN 60898). */
export const TRIPS: Record<Curve, readonly [number, number]> = { B: [3, 5], C: [5, 10], D: [10, 20] }

/** The smallest of these ratings that carries what is running and is sure to let it start. */
export const holdsStart = (curve: Curve, run: number, start: number, ratings: readonly number[]): number | undefined => ratings.find((q) => q >= run - 1e-6 && q * TRIPS[curve][0] >= start - 1e-6)

// ───────────────────────── Conduit and trunking ─────────────────────────

/** A single-core cable as the On-Site Guide counts it (Appendix E): in conduit up to 3 m and straight, in any other run of conduit, and in trunking with 70 °C and with 90 °C insulation. */
interface Core {
  id: string
  label: string
  csa: number
  short: number
  long: number
  /** Not given for 1 mm² in trunking. */
  trunk?: readonly [number, number]
}
export const CORES: readonly Core[] = [
  { id: '1', label: '1 mm² solid', csa: 1, short: 22, long: 16 },
  { id: '1.5', label: '1.5 mm² solid', csa: 1.5, short: 27, long: 22, trunk: [8, 8.6] },
  { id: '1.5s', label: '1.5 mm² stranded', csa: 1.5, short: 31, long: 22, trunk: [8.6, 9.6] },
  { id: '2.5', label: '2.5 mm² solid', csa: 2.5, short: 39, long: 30, trunk: [11.9, 11.9] },
  { id: '2.5s', label: '2.5 mm² stranded', csa: 2.5, short: 43, long: 30, trunk: [12.6, 13.9] },
  { id: '4', label: '4 mm²', csa: 4, short: 58, long: 43, trunk: [16.6, 18.1] },
  { id: '6', label: '6 mm²', csa: 6, short: 88, long: 58, trunk: [21.2, 22.9] },
  { id: '10', label: '10 mm²', csa: 10, short: 146, long: 105, trunk: [35.3, 36.3] },
  { id: '16', label: '16 mm²', csa: 16, short: 202, long: 145, trunk: [47.8, 50.3] },
  { id: '25', label: '25 mm²', csa: 25, short: 385, long: 217, trunk: [73.9, 75.4] },
]
export const CORE = Object.fromEntries(CORES.map((c) => [c.id, c])) as Record<string, Core>
/** The one for a conductor of this size: up to 2.5 mm² it is usually solid in 70 °C singles, and stranded in 90 °C ones. */
export const coreFor = (csa: number, hot = false): Core | undefined => CORES.find((c) => c.csa === csa && (!hot || c.csa > 2.5 || c.id.endsWith('s') || c.csa === 1))

export interface Core1 {
  core: string
  n: number
}
export interface Fits {
  label: string
  /** What it takes, and what is in it, as the book counts them. */
  room: number
  used: number
}

/** Conduit up to 3 m long without a bend. */
const STRAIGHT: Record<number, number> = { 16: 290, 20: 460, 25: 800, 32: 1400, 38: 1900, 50: 3500, 63: 5600 }
/** How the columns of the book for anything longer run: [a, b] for a ÷ (b + metres, doubled for each bend). They come out at its figures to the last one. */
const BENT: Record<number, readonly [number, number]> = { 16: [6000, 30], 20: [10000, 31], 25: [19000, 33], 32: [36000, 36] }
/** The bigger ones are given as so many times the 32 mm. */
const TIMES_32: Record<number, number> = { 38: 1.4, 50: 2.6, 63: 4.2 }
export const CONDUITS = Object.keys(STRAIGHT).map(Number)
/** As far as the book goes between two boxes: ten metres, and less of it with three bends or four. */
export const conduitTooLong = (metres: number, bends: number): boolean => metres > 10 || bends > 4 || metres * 2 ** bends > 40
const isShort = (metres: number, bends: number) => bends === 0 && metres <= 3

export function conduitRoom(mm: number, metres: number, bends: number): number {
  if (isShort(metres, bends)) return STRAIGHT[mm]
  const [a, b] = BENT[mm] ?? BENT[32]
  return Math.round(Math.round(a / (b + metres * 2 ** bends)) * (TIMES_32[mm] ?? 1))
}

/** These cables in each size of conduit, smallest first. */
export function inConduit(cables: readonly Core1[], metres: number, bends: number): Fits[] {
  const used = cables.reduce((t, x) => t + x.n * (CORE[x.core]?.[isShort(metres, bends) ? 'short' : 'long'] ?? 0), 0)
  return CONDUITS.map((mm) => ({ label: `${mm} mm`, room: conduitRoom(mm, metres, bends), used }))
}

/** Trunking by its size, and what the book lets go in it. */
const TRUNKING: readonly (readonly [number, number, number])[] = [
  [75, 25, 738], [50, 38, 767], [100, 25, 993], [50, 50, 1037], [75, 38, 1146], [100, 38, 1542], [75, 50, 1555], [100, 50, 2091], [75, 75, 2371], [150, 50, 3091], [100, 75, 3189], [200, 50, 4145], [100, 100, 4252],
  [150, 75, 4743], [200, 75, 6359], [150, 100, 6394], [200, 100, 8572], [150, 150, 9697], [200, 150, 13001], [200, 200, 17429],
]

/** These cables in each size of trunking, smallest first. The book has no figure for 1 mm² there: it is counted as 1.5. */
export function inTrunking(cables: readonly Core1[], hot: boolean): Fits[] {
  const used = cables.reduce((t, x) => t + x.n * ((CORE[x.core]?.trunk ?? CORE['1.5'].trunk!)[hot ? 1 : 0] ?? 0), 0)
  return TRUNKING.map(([w, h, room]) => ({ label: `${w} × ${h} mm`, room, used }))
}

// ───────────────────────── Earth electrodes ─────────────────────────

/** What ground usually comes to, Ω·m (BS 7430). It may be a third of that, or three times it: only a test says. */
export const SOILS: readonly { label: string; ohm: number }[] = [
  { label: 'Light clay or river silt', ohm: 5 },
  { label: 'Clay', ohm: 10 },
  { label: 'Marl', ohm: 20 },
  { label: 'Chalk', ohm: 50 },
  { label: 'Sandstone', ohm: 100 },
  { label: 'Hard limestone', ohm: 300 },
  { label: 'Slate or granite', ohm: 1000 },
]

/** How much rods in a line get in one another's way, by how many there are of them, from two up (BS 7430). */
const IN_LINE = [1, 1.66, 2.15, 2.54, 2.87, 3.15, 3.39, 3.61, 3.81]
export const MOST_RODS = IN_LINE.length + 1

/** Resistance to earth of a rod, or of several in a line joined together, Ω (BS 7430). Metres, but the thickness of the rod in millimetres. */
export function rodOhms(soil: number, metres: number, mm: number, rods = 1, apart = metres): number {
  const n = Math.min(MOST_RODS, Math.max(1, Math.round(rods)))
  const near = n > 1 && apart > 0 ? (IN_LINE[n - 2] * metres) / apart : 0
  return (soil / (2 * Math.PI * metres * n)) * (Math.log((8 * metres * 1000) / mm) - 1 + near)
}

/** The electrode is what they come to between them, unless one of them is more than 5 % away from that: then the spikes were too close. */
export function electrodeTest(read: readonly (number | undefined)[]): { ohms: number; off: number; good: boolean } | undefined {
  const got = read.filter((x): x is number => x !== undefined && x > 0)
  if (got.length < 3) return undefined
  const ohms = got.reduce((t, x) => t + x, 0) / got.length
  const off = Math.max(...got.map((x) => Math.abs(x - ohms))) / ohms
  return { ohms, off, good: off <= 0.05 + 1e-9 }
}

// ───────────────────────── Drivers and batteries ─────────────────────────

/** How many fittings may come on at once on a breaker, from the most their maker allows on a B16: that goes with the current each breaker is sure to let by. */
export const startsOn = (b16: number, curve: Curve, rating: number): number => Math.floor((b16 * rating * TRIPS[curve][0]) / (16 * TRIPS.B[0]) + 1e-9)

/** Amp-hours a battery needs to keep a load going. `spare`: what is added for the capacity it loses as it gets older. */
export const batteryAh = (watts: number, volts: number, hours: number, eff: number, spare: number): number => (watts / (volts * eff)) * hours * (1 + spare)
/** How long a battery lasts, in hours, once it has lost that much. */
export const batteryHours = (ah: number, watts: number, volts: number, eff: number, spare: number): number => (ah * volts * eff) / (watts * (1 + spare))
