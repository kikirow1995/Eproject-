// One set of figures for all the calculators: what is typed into one of them is there in the rest. What nobody has typed is what
// a circuit of that sort usually has, or comes from a circuit of the job where the figures were taken from one. It is all kept on
// this device until it is cleared, and goes nowhere else.

import { create } from 'zustand'
import { CABLE_TYPE, CABLE_TYPES, OCPD_TYPE, OCPD_TYPES, REF_METHODS, VD_LIMIT, curveFor } from '../../elec/bs7671'
import { usualCpc } from '../../elec/cables'
import { ringLoad } from '../../elec/ring'
import { ALLOWED, CORES, ampsFor, faultFromZe, kwFor, type Core1, type LoadLine } from '../../elec/tools'
import { CIRCUIT_KIND_LABEL, CIRCUIT_TEMPLATES, type CircuitTemplate } from '../../model/catalog'
import { startOf } from '../../model/supply'
import type { CableTypeId, CircuitKind, Earthing, ID, Ocpd, OcpdType, RefMethod } from '../../model/types'
import { keepSmall, readSmall } from '../../platform/small'
import { who } from '../../platform/who'

// ───────────────────────── What can be typed in ─────────────────────────

type Is<T> = (x: unknown) => x is T
/** Each box, with what may be in it: what was kept by an older app, or half written, is left out rather than trusted. */
type Typed<S> = { [K in keyof S]?: S[K] extends Is<infer T> ? T : never }

const num: Is<number> = (x): x is number => typeof x === 'number' && isFinite(x) && x >= 0
/** A temperature may be below nothing. */
const any: Is<number> = (x): x is number => typeof x === 'number' && isFinite(x)
const yes: Is<boolean> = (x): x is boolean => typeof x === 'boolean'
const of = <T extends string>(list: readonly T[]): Is<T> => (x): x is T => list.includes(x as T)
const listOf = <T,>(ok: (x: Partial<T>) => boolean): Is<T[]> => (x): x is T[] => Array.isArray(x) && x.length <= 60 && x.every((y) => !!y && typeof y === 'object' && ok(y as Partial<T>))

export const EARTHING: readonly Earthing[] = ['TN-C-S (PME)', 'TN-S', 'TT', 'TN-C-S (PNB)']

/** About one circuit. What is typed for a ring is kept apart from the rest: its length is all the way round, and its current is no load of anybody's. */
const RUN = {
  /** The load, whichever of the two was typed: the other follows. */
  kw: num,
  amps: num,
  length: num,
  spur: num,
  type: of<OcpdType>(OCPD_TYPES.map((o) => o.id)),
  curve: of<Ocpd['curve']>(OCPD_TYPES.flatMap((o) => o.curves ?? [])),
  /** 0: whatever suits the load. */
  rating: num,
  maxZs: num,
  rcd: yes,
  idn: num,
  cable: of<CableTypeId>(CABLE_TYPES.map((c) => c.id)),
  /** 0: the smallest that will do. */
  csa: num,
  cpc: num,
  method: of<RefMethod>(REF_METHODS.map((m) => m.id)),
  maxVd: num,
}
/** Where it is, and what it is fed from. */
const PLACE = {
  u0: num,
  three: yes,
  pf: num,
  ze: num,
  earthing: of<Earthing>(EARTHING),
  ipf: num,
  /** Volt drop on the way to its board, %. */
  before: num,
  ambient: any,
  ground: any,
  grouped: num,
  insulation: num,
  /** Of the cable, when it is tested. */
  cold: any,
}
/** One more line of a maximum demand than the sum needs: what it is called, and its load in kilowatts where that is what was typed. */
export interface Load extends LoadLine {
  name?: string
  kw?: number
}
/** What only one of the calculators asks for. */
const OWN = {
  r1: num,
  rn: num,
  r2: num,
  /** Which reading of a run was taken: both conductors, or the earth by itself. */
  reads: of<'both' | 'earth'>(['both', 'earth']),
  slow: yes,
  zsAt: num,
  secs: num,
  k: num,
  shop: yes,
  loads: listOf<Load>((x) => Object.keys(ALLOWED.shop).includes(x.sort!) && num(x.amps) && num(x.n) && (x.name === undefined || typeof x.name === 'string') && (x.kw === undefined || num(x.kw))),
  fuse: num,
  motorKw: num,
  /** Its full-load current, where that is what its plate says. */
  motorA: num,
  eff: num,
  motorPf: num,
  start: of<'direct' | 'star' | 'soft'>(['direct', 'star', 'soft']),
  times: num,
  readRod: yes,
  soil: num,
  rod: num,
  thick: num,
  rods: num,
  apart: num,
  ra1: num,
  ra2: num,
  ra3: num,
  idnRod: num,
  trunk: yes,
  hot: yes,
  wires: listOf<Core1>((x) => CORES.some((c) => c.id === x.core) && num(x.n)),
  between: num,
  bends: num,
  starts: yes,
  ledW: num,
  ledN: num,
  ledShare: num,
  b16: num,
  ledA: num,
  ledCurve: of<'B' | 'C' | 'D'>(['B', 'C', 'D']),
  ledRating: num,
  lasts: yes,
  emW: num,
  emV: num,
  emH: num,
  emEff: num,
  emSpare: num,
  emAh: num,
}

export type Run = Typed<typeof RUN>
export type Place = Typed<typeof PLACE>
export type Own = Typed<typeof OWN>
export type Boxes = Run & Place & Own
const RUN_KEYS = Object.keys(RUN) as (keyof Run)[]
/** Only the ones about the circuit itself. */
export const runOf = (x: Boxes): Run => Object.fromEntries(RUN_KEYS.filter((k) => x[k] !== undefined).map((k) => [k, x[k]])) as Run
export const PLACE_KEYS = Object.keys(PLACE) as (keyof Place)[]
/** Whose figures a job has its own way of coming to: change one of these, and a circuit is no longer worked out on the board it is on. */
export const SUPPLY_KEYS = ['u0', 'three', 'ze', 'earthing', 'ipf', 'before'] as const satisfies readonly (keyof Place)[]

const only = <S extends Record<string, Is<unknown>>>(shape: S, x: unknown): Typed<S> => {
  const had = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  return Object.fromEntries(Object.entries(shape).filter(([k, ok]) => ok(had[k])).map(([k]) => [k, had[k]])) as Typed<S>
}

// ───────────────────────── The set ─────────────────────────

/** What a circuit of the job gives to start from. */
export interface Had {
  kind: CircuitKind
  run: Run
  place: Place
  /** What has been read on it: a ring, end to end. */
  read?: Pick<Own, 'r1' | 'rn' | 'r2'>
}
/** The circuit the figures came from. What it had is kept too, for when its job is no longer open. */
export interface From {
  project: ID
  circuit: ID
  name: string
  had: Had
}
export interface Kept {
  kind: CircuitKind
  ring: Run
  run: Run
  rest: Place & Own
  from?: From
  /** The calculators, the one used last first. */
  last: string[]
}

const KEEP = 'eproject-figures'
const KINDS = Object.keys(CIRCUIT_KIND_LABEL) as CircuitKind[]
const FRESH: Kept = { kind: 'other', ring: {}, run: {}, rest: {}, last: [] }

/** What was kept, as far as it can be made out. */
export function readKept(text: string | null): Kept {
  try {
    const x = JSON.parse(text ?? '') as Partial<Kept>
    const kind = (k: unknown): k is CircuitKind => KINDS.includes(k as CircuitKind)
    const from = x.from
    const had = from?.had
    return {
      kind: kind(x.kind) ? x.kind : FRESH.kind,
      ring: only(RUN, x.ring),
      run: only(RUN, x.run),
      rest: only({ ...PLACE, ...OWN }, x.rest),
      ...(from && typeof from.project === 'string' && typeof from.circuit === 'string' && typeof from.name === 'string' && had && kind(had.kind)
        ? { from: { project: from.project, circuit: from.circuit, name: from.name, had: { kind: had.kind, run: only(RUN, had.run), place: only(PLACE, had.place), read: only({ r1: num, rn: num, r2: num }, had.read) } } }
        : {}),
      last: Array.isArray(x.last) ? x.last.filter((s) => typeof s === 'string').slice(0, 20) : [],
    }
  } catch {
    return FRESH
  }
}

export const useFigures = create<Kept>(() => FRESH)

/** Whose they are, once they have been read. They may have the name of a circuit in them, so everybody who signs in on a device has their own. */
let whose: string | undefined
const keptAs = () => (whose ? `${KEEP}-${whose}` : KEEP)

/** Read what was kept. Before anything else is done with the figures, and not until it is known who is at the device. */
export function openFigures(): void {
  if (whose === who()) return
  whose = who()
  useFigures.setState(readKept(readSmall(keptAs()) ?? null), true)
}
useFigures.subscribe((k) => {
  if (whose !== undefined) keepSmall(keptAs(), JSON.stringify(k))
})

// ───────────────────────── What has not been typed ─────────────────────────

/** The sorts of circuit in the words they are asked about in. One that is new to the app goes by what it is called there. */
const IN_WORDS: Partial<Record<CircuitKind, string>> = {
  other: 'One load or appliance',
  ring: 'Ring main — sockets',
  radial: 'Radial — sockets',
  immersion: 'Immersion heater',
  heating: 'Heating or boiler',
  ev: 'Car charger',
  fire: 'Smoke alarms',
  distribution: 'Sub-main to another board',
}
/** The one load that may be anything first, then as the job has them. */
export const KIND_CHOICES = [...KINDS].sort((a, b) => Number(b === 'other') - Number(a === 'other')).map((value) => ({ value, label: IN_WORDS[value] ?? CIRCUIT_KIND_LABEL[value] }))

/** Loads that are one thing with a figure on its plate. Sockets, lights and alarms take whatever is put on them. */
export const isLoad = (kind: CircuitKind): boolean => !['ring', 'radial', 'lighting', 'fire'].includes(kind)

/** What a new circuit of that sort starts with. One the app has no template for is taken as one load by itself. */
export const usualFor = (kind: CircuitKind): CircuitTemplate => CIRCUIT_TEMPLATES.find((t) => t.kind === kind) ?? CIRCUIT_TEMPLATES.find((t) => t.kind === 'cooker')!

/** How far they usually go, metres: all the way round for a ring. */
const METRES: Partial<Record<CircuitKind, number>> = { ring: 60, radial: 20, lighting: 30, fire: 30, distribution: 25 }
/** The load there is before anybody has said: a shower, or a car charger. */
const START_KW = 7.2

/** Every figure there is a use for, typed or not. */
export interface Figures {
  kind: CircuitKind
  ring: boolean
  three: boolean
  u0: number
  pf: number
  kw: number
  amps: number
  /** Somebody has said what the load is. */
  given: boolean
  length: number
  spur: number
  type: OcpdType
  curve: Ocpd['curve']
  rating: number
  maxZs?: number
  rcd: boolean
  idn: number
  cable: CableTypeId
  csa: number
  cpc: number
  method: RefMethod
  maxVd: number
  ze: number
  earthing: Earthing
  ipf: number
  before: number
  ambient: number
  ground: number
  grouped: number
  insulation: number
  cold: number
}

/** What is in each box: typed, or else from the circuit the figures came from. */
export function inBoxes(k: Pick<Kept, 'ring' | 'run' | 'rest'>, kind: CircuitKind, had?: Had): Boxes {
  const ring = kind === 'ring'
  const typed = ring ? k.ring : k.run
  const v: Boxes = { ...had?.place, ...(had && (had.kind === 'ring') === ring ? { ...had.run, ...had.read } : {}), ...k.rest, ...typed }
  // one of these typed over is the end of what went with it
  if (typed.kw !== undefined) delete v.amps
  if (typed.cpc === undefined && (typed.csa !== undefined || typed.cable !== undefined)) delete v.cpc
  if (typed.maxZs === undefined && (typed.type !== undefined || typed.curve !== undefined || typed.rating !== undefined)) delete v.maxZs
  return v
}

/** The nearest size a cable is made in, going up. 0 stays as it is. */
const madeIn = (cable: CableTypeId, csa: number) => {
  const { sizes } = CABLE_TYPE[cable]
  return !csa || sizes.includes(csa) ? csa : (sizes.find((s) => s >= csa) ?? sizes[sizes.length - 1])
}

export function filledIn(kind: CircuitKind, v: Boxes): Figures {
  const t = usualFor(kind)
  const ring = kind === 'ring'
  const u0 = v.u0 || startOf('u0')
  const pf = v.pf || 1
  const three = isLoad(kind) && !!v.three
  const type = v.type ?? t.ocpd.type
  const has = OCPD_TYPE[type].ratings
  const upTo = (a: number) => has.find((q) => q >= a - 1e-6) ?? has[has.length - 1]
  const typed = v.amps ?? (v.kw === undefined ? undefined : ampsFor(v.kw, u0, pf, three))
  const start = kind === 'other' ? ampsFor(START_KW, u0, pf, three) : t.ib
  // one load has the device that suits it; sockets and lights have the one they usually do, or a bigger one if that is not enough
  const least = Math.max(typed !== undefined && isLoad(kind) ? 0 : kind === 'other' ? start! : t.ocpd.rating, ring ? 0 : (typed ?? 0))
  const rating = v.rating ? upTo(v.rating) : upTo(least)
  const amps = typed ?? (ring ? ringLoad(rating) : (start ?? rating))
  const cable = v.cable ?? t.cable
  const methods = CABLE_TYPE[cable].methods
  const csa = madeIn(cable, v.csa ?? 0)
  const ze = v.ze ?? startOf('ze')
  const earthing = v.earthing ?? startOf('earthing')
  return {
    kind, ring, three, u0, pf, amps, rating, type, cable, csa, ze, earthing,
    kw: v.kw ?? kwFor(amps, u0, pf, three),
    given: typed !== undefined,
    length: v.length ?? METRES[kind] ?? 15,
    spur: ring ? (v.spur ?? 0) : 0,
    curve: curveFor(type, v.curve ?? t.ocpd.curve),
    ...(v.maxZs ? { maxZs: v.maxZs } : {}),
    rcd: v.rcd ?? t.rcd,
    idn: v.idn || 30,
    cpc: csa ? (CABLE_TYPE[cable].cpc?.[csa] ?? v.cpc ?? usualCpc(cable, csa)) : 0,
    method: [v.method, t.method].find((m) => m && methods.includes(m)) ?? methods[0],
    maxVd: v.maxVd || (kind === 'lighting' ? VD_LIMIT.lighting : VD_LIMIT.other),
    // an electrode says nothing about how much the supply can put between line and neutral
    ipf: v.ipf ?? (earthing === 'TT' ? 0 : faultFromZe(ze, u0, three ? 3 : 1)),
    before: v.before ?? 0,
    ambient: v.ambient ?? 30,
    ground: v.ground ?? 20,
    grouped: Math.max(1, Math.round(v.grouped ?? 1)),
    insulation: v.insulation ?? 0,
    cold: v.cold ?? 20,
  }
}

// ───────────────────────── Changing them ─────────────────────────

const without = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T

/** The figures as they would be with some more typed in. One given as undefined is taken out again, and goes back to what it was before anybody typed. */
export function withTyped(k: Kept, patch: Boxes, kind: CircuitKind = k.kind): Kept {
  const about = Object.fromEntries(Object.entries(patch).filter(([x]) => RUN_KEYS.includes(x as keyof Run))) as Run
  const rest = Object.fromEntries(Object.entries(patch).filter(([x]) => !RUN_KEYS.includes(x as keyof Run))) as Place & Own
  const where = kind === 'ring' ? 'ring' : 'run'
  const was: Run = { ...k[where] }
  if ('kw' in about) delete was.amps
  if ('amps' in about) delete was.kw
  // the earth that comes with a cable follows its type and size
  if ('csa' in about || 'cable' in about) delete was.cpc
  if ('type' in about || 'curve' in about || 'rating' in about) delete was.maxZs
  return { ...k, [where]: without({ ...was, ...about }), rest: without({ ...k.rest, ...rest }) }
}
export const typeIn = (patch: Boxes, kind?: CircuitKind): void => useFigures.setState((k) => withTyped(k, patch, kind))

/** What the circuit the figures came from still has a say in, once they are no longer that circuit's. */
const asTyped = (k: Kept): Pick<Kept, 'ring' | 'run' | 'rest'> => {
  const had = k.from?.had
  if (!had) return k
  const v = inBoxes(k, had.kind, had)
  const run = runOf(v)
  return { ring: had.kind === 'ring' ? run : k.ring, run: had.kind === 'ring' ? k.run : run, rest: { ...had.place, ...k.rest } }
}

/** Let go of the circuit the figures came from. They stay as they are. */
export const letGo = (): void => useFigures.setState((k) => ({ ...asTyped(k), from: undefined }))

/**
 * Another sort of circuit. How far it goes and what it is fed from stay as they were typed, and so does the load from one appliance to
 * another. The device and the cable are what the sum is for, so they start again.
 */
export function setKind(kind: CircuitKind): void {
  useFigures.setState((k) => {
    if (kind === k.kind) return k
    const now = asTyped(k)
    const { length, kw, amps } = now.run
    const load = isLoad(kind) && (isLoad(k.kind) || k.kind === 'ring')
    return { ...now, kind, from: undefined, ...(kind === 'ring' ? {} : { run: without({ length, ...(load ? { kw, amps } : {}) }) }) }
  })
}

/** What was read or worked out on one circuit, and says nothing about the next. */
const ITS_OWN: (keyof Own)[] = ['r1', 'rn', 'r2', 'zsAt', 'secs', 'k', 'slow']

/** Start from what a circuit of the job has. What had been typed about another one goes. */
export const takeFrom = (from: From): void =>
  useFigures.setState((k) => ({
    kind: from.had.kind,
    from,
    ring: from.had.kind === 'ring' ? {} : k.ring,
    run: from.had.kind === 'ring' ? k.run : {},
    rest: without({ ...k.rest, ...Object.fromEntries([...PLACE_KEYS, ...ITS_OWN].map((x) => [x, undefined])) }),
  }))

/** Whether that would lose anything somebody has typed. */
export const typedOver = (k: Kept, kind: CircuitKind): boolean => Object.keys(kind === 'ring' ? k.ring : k.run).length > 0 || [...PLACE_KEYS, ...ITS_OWN].some((x) => k.rest[x] !== undefined)

/** Say which circuit it now is: it has just been put on it. `run`: what was put there, for one the figures did not come from, so that undoing it leaves the sum as it was. */
export const belongsTo = (from: From, run?: Run): void => useFigures.setState({ from, kind: from.had.kind, ...(run ? { [from.had.kind === 'ring' ? 'ring' : 'run']: run } : {}) })

const typedIn = ({ kind, ring, run, rest, from }: Kept) => ({ kind, ring, run, rest, from })
/** Something about to be done to the figures, and how to put them back as they were. */
export function takeBack(): () => void {
  const was = typedIn(useFigures.getState())
  return () => useFigures.setState(was)
}

/** Clear all there is. */
export const clearAll = (): void => useFigures.setState(typedIn(FRESH))
/** Clear what one calculator goes by: its own boxes, and the ones it shares where it does. */
export function clearFigures(own: readonly (keyof (Place & Own))[], shared: boolean): void {
  useFigures.setState((k) => {
    const gone = Object.fromEntries([...own, ...(shared ? PLACE_KEYS : [])].map((x) => [x, undefined]))
    return { rest: without({ ...k.rest, ...gone }), ...(shared ? { kind: FRESH.kind, ring: {}, run: {}, from: undefined } : {}) }
  })
}
/** Whether there is anything to clear at all. */
export const anythingTyped = (k: Kept): boolean => anyTyped(k, Object.keys(k.rest) as (keyof (Place & Own))[], true)
/** Whether there is anything to clear. */
export const anyTyped = (k: Kept, own: readonly (keyof (Place & Own))[], shared: boolean): boolean =>
  own.some((x) => k.rest[x] !== undefined) || (shared && (!!k.from || k.kind !== FRESH.kind || PLACE_KEYS.some((x) => k.rest[x] !== undefined) || Object.keys(k.run).length + Object.keys(k.ring).length > 0))

/** The calculator that has just been opened, to be the first of the ones used last. */
export const usedLast = (id: string): void => useFigures.setState((k) => (k.last[0] === id ? k : { last: [id, ...k.last.filter((x) => x !== id)] }))
