// Between the calculators and the job that is open: what one of its circuits has to start from, the sum for it, and putting what was
// worked out back. A circuit of the job is worked out in the job, on its own board and along its own cables, so that a calculator never
// says anything else than the circuit's own page would.

import { OCPD_TYPE, CABLE_TYPE, isOpen, maxZs, maxZsRcd, mvPerAm, setDevice } from '../../elec/bs7671'
import { boardDemand, boardLoads, calcAll, calcCircuit, incomingRating, suggestSize, type CircuitResult } from '../../elec/calc'
import { sizeText, usualCpc } from '../../elec/cables'
import { COOKER_SOCKET, coreFor, type Core1, type LoadSort } from '../../elec/tools'
import { onlyMeasured } from '../../elec/readings'
import { addBoard, addCircuit, circuitRef, newProject, normaliseCable, setCable } from '../../model/ops'
import { useStore, wayBack } from '../../model/store'
import { say } from '../../model/supply'
import type { Board, Circuit, CircuitKind, ID, Ocpd, Project } from '../../model/types'
import { EARTHING, SUPPLY_KEYS, filledIn, inBoxes, openFigures, runOf, takeFrom, usedLast, usualFor, withTyped, type Boxes, type Figures, type From, type Had, type Kept, type Load, type Run } from './figures'

const to = (n: number, dp: number) => Number(n.toFixed(dp))
const clean = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T

export const nameOf = (p: Project, c: Circuit): string => `${circuitRef(p, c)}. ${c.name}`

// ───────────────────────── From a circuit ─────────────────────────

/** What a circuit has, and what the job has worked out for it. A radial that comes back to its board is the ring it is worked out as. */
export function hadBy(p: Project, c: Circuit): Had {
  const r = calcAll(p).get(c.id) ?? calcCircuit(p, c)
  const ring = c.kind === 'ring' || !!r.looped
  const t = onlyMeasured(c.test)
  const read = (n: number | undefined) => (n === undefined || isOpen(n) ? undefined : n)
  const length = ring ? (r.ring ? to(r.ring.loop, 1) : c.lengthOverride) : r.lengthSource === 'none' ? undefined : to(r.designLength, 1)
  const kind = ring ? 'ring' : c.kind
  const usual = filledIn(kind, {}).maxVd
  return {
    kind,
    run: clean({
      amps: ring ? c.ib : to(r.Ib, 1),
      length,
      spur: ring ? c.spurLength ?? (r.ring?.spur ? to(r.ring.spur.m, 1) : undefined) : undefined,
      type: c.ocpd.type, curve: c.ocpd.curve, rating: c.ocpd.rating, maxZs: c.ocpd.maxZs,
      rcd: !!r.rcd, idn: r.rcd?.idn,
      cable: c.cable, csa: c.csa, cpc: c.cpc, method: c.method,
      maxVd: r.vdLimit === usual ? undefined : r.vdLimit,
    }),
    place: clean({
      u0: p.supply.u0,
      three: r.phases === 3,
      ze: to(r.zdb, 3),
      earthing: EARTHING.find((e) => e === p.supply.earthing),
      ipf: to(r.ipf, 2),
      before: r.vdUpPct > 0.005 ? to(r.vdUpPct, 2) : undefined,
      ambient: c.ambient, ground: c.groundTemp, grouped: c.grouped, insulation: c.insulationMm,
    }),
    ...(ring ? { read: clean({ r1: read(t.r1), rn: read(t.rn), r2: read(t.r2) }) } : {}),
  }
}

export const fromCircuit = (p: Project, c: Circuit): From => ({ project: p.id, circuit: c.id, name: nameOf(p, c), had: hadBy(p, c) })

// ───────────────────────── The sum ─────────────────────────

export interface Size {
  csa: number
  cpc: number
}
export interface Sum {
  /** Every figure, with the size of cable that was worked out where that was asked for. */
  f: Figures
  /** What is in each box: typed, or from the circuit. */
  v: Boxes
  /** The circuit of the open job that the figures came from, as it is in the job now, and what it had. */
  of?: Circuit
  had?: Had
  p: Project
  c: Circuit
  r: CircuitResult
  /** The smallest size of that cable that passes every check. */
  best?: Size
  /** The size was left to the sum. */
  auto: boolean
}

/** Put figures on a circuit: those that `which` has something for. Works on a copy as it does on the circuit itself. */
export function putOn(c: Circuit, f: Figures, which: Boxes): void {
  const has = (...k: (keyof Boxes)[]) => k.some((x) => which[x] !== undefined)
  if (has('type', 'curve', 'rating')) setDevice(c.ocpd, { type: f.type, curve: f.curve, rating: f.rating })
  if (has('maxZs')) c.ocpd.maxZs = f.maxZs
  // the size goes with the cable and the way it is run, so the three of them go together
  if (has('cable', 'csa', 'cpc')) setCable(c, { cable: f.cable, ...(f.csa ? { csa: f.csa, cpc: f.cpc } : {}) })
  if (has('method', 'cable')) c.method = f.method
  normaliseCable(c)
  if (has('amps', 'kw')) c.ib = to(f.amps, 1)
  if (has('length')) c.lengthOverride = f.length
  if (has('spur') && f.ring) c.spurLength = f.spur || undefined
  if (has('ambient')) c.ambient = f.ambient
  if (has('ground')) c.groundTemp = f.ground
  if (has('grouped')) c.grouped = f.grouped
  if (has('insulation')) c.insulationMm = f.insulation
  if (has('rcd')) c.rcd = f.rcd
  if (has('maxVd')) c.maxVd = f.maxVd
}

const copyOf = (c: Circuit): Circuit => ({ ...c, ocpd: { ...c.ocpd } })

/** A circuit by itself, on a board that has what was typed in for it. */
function onItsOwn(f: Figures, v: Boxes): { p: Project; c: Circuit } {
  const p = newProject('calc')
  Object.assign(p.supply, { u0: f.u0, ze: f.ze, earthing: f.earthing, pfc: f.ipf })
  if (v.ze !== undefined) say(p.supply, 'ze')
  const b = p.buildings[0]
  const at = { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 }
  const board = addBoard(p, at, { phases: f.three ? 3 : 1 })
  if (f.before > 0) {
    // a metre of sub-main, carrying whatever loses that much on the way
    const up = addBoard(p, at)
    const feed = addCircuit(p, up.id, 'submain', { lengthOverride: 1, rcd: false })
    feed.ib = ((f.before / 100) * f.u0 * 1000) / (mvPerAm(feed.cable, feed.csa, 1) ?? 1)
    board.fedBy = feed.id
    board.zdb = f.ze
    board.ipf = f.ipf || undefined
  }
  // a load with no more said about it is taken as power: lighting is the only thing that may go in anything smaller
  const c = addCircuit(p, board.id, usualFor(f.kind).id, { kind: f.kind === 'other' ? 'heating' : f.kind, phase: f.three ? '3P' : 'L1', rcd: f.rcd, rcdIdn: f.idn, method: f.method, lengthOverride: f.length })
  const { amps: _, ...rest } = f
  putOn(c, f, rest as unknown as Boxes)
  c.ib = f.ring && !f.given ? undefined : f.amps
  c.method = f.method
  return { p, c }
}

/** The sum for the figures as they stand. `as`: for that sort of circuit, whichever is being worked on. */
export function workOut(k: Kept, job: Project | null, as: CircuitKind = k.kind): Sum {
  const there = k.from && job?.id === k.from.project ? job.circuits.find((c) => c.id === k.from!.circuit) : undefined
  const had = there ? hadBy(job!, there) : k.from?.had
  const v = inBoxes(k, as, had)
  const f = filledIn(as, v)
  const typed: Boxes = { ...k.rest, ...(as === 'ring' ? k.ring : k.run) }
  // on its own board for as long as nothing is said about the supply that the job does not have
  const own = there && had!.kind === as && !SUPPLY_KEYS.some((x) => k.rest[x] !== undefined && k.rest[x] !== had!.place[x])
  let p: Project
  let c: Circuit
  if (own) {
    p = job!
    c = copyOf(there)
    putOn(c, f, typed)
    // nothing drawn, and nothing typed in: it goes by the usual length, as the box for it says
    if (v.length === undefined) c.lengthOverride = f.length
  } else ({ p, c } = onItsOwn(f, v))
  const auto = !f.csa
  if (auto) {
    const { sizes } = CABLE_TYPE[c.cable]
    c.csa = sizes[sizes.length - 1]
    c.cpc = usualCpc(c.cable, c.csa)
  }
  const best = suggestSize(p, c)
  if (auto && best) Object.assign(c, best)
  const mine = had?.kind === as
  return { f: { ...f, csa: c.csa, cpc: c.cpc }, v, ...(there && mine ? { of: there } : {}), ...(mine ? { had } : {}), p, c, r: calcCircuit(p, c), best, auto }
}

/** What would do instead, where what was chosen will not: the smallest of that cable on the same device, or else with the device left to the sum as well. */
export function insteadOf(k: Kept, job: Project | null, s: Sum): { put: Boxes; sum: Sum } | undefined {
  if (s.r.status !== 'fail') return undefined
  const tries: Boxes[] = [...(s.auto ? [] : [{ csa: 0 }]), ...(s.v.rating ? [{ csa: 0, rating: 0 }] : [])]
  for (const put of tries) {
    const sum = workOut(withTyped(k, put, s.f.kind), job, s.f.kind)
    if (sum.best && sum.r.status !== 'fail') return { put, sum }
  }
  return undefined
}

/** How far a size of cable can go before its volt drop, or its Zs, comes to the most it may be, metres. */
export interface Reach extends Size {
  /** It is big enough for the device it is on. */
  carries: boolean
  drop?: number
  zs?: number
}

/** Each size of the cable of a sum, and how far it can go: all the way round, for a ring. Both go up evenly with the length, so two lengths give the rest. */
export function reaches({ p, c, r }: Sum): Reach[] {
  // away from whatever is drawn for it: this is about any run of that cable
  const plain: Circuit = { ...c, id: 'calc', ib: r.Ib, maxVd: r.vdLimit, kind: r.looped ? 'ring' : c.kind }
  const most = p.supply.earthing === 'TT' && r.rcd?.idn ? maxZsRcd(r.rcd.idn) : maxZs(c.ocpd, r.time, p.supply.u0)
  const upTo = (a: number, b: number, limit: number | undefined) => (limit === undefined || !(b > a) ? undefined : Math.max(0, ((limit - a) / (b - a)) * 99 + 1))
  return CABLE_TYPE[c.cable].sizes.map((csa) => {
    const cpc = csa === c.csa ? c.cpc : usualCpc(c.cable, csa)
    const [a, b] = [1, 100].map((lengthOverride) => calcCircuit(p, { ...plain, csa, cpc, lengthOverride }))
    return { csa, cpc, carries: a.checks.capacity === 'pass' || a.checks.capacity === 'away', drop: a.vdPct === undefined ? undefined : upTo(a.vdPct, b.vdPct!, a.vdLimit), zs: upTo(a.zsDesign, b.zsDesign, most) }
  })
}

// ───────────────────────── Back to the job ─────────────────────────

export function deviceText(o: Pick<Ocpd, 'type' | 'curve' | 'rating'>): string {
  const d = OCPD_TYPE[o.type]
  return o.type === 'BS3871' ? `${o.rating} A type ${o.curve} ${d.bs} breaker` : d.curves ? `${o.curve}${o.rating} ${o.type}` : o.type === 'MCCB' ? `${o.rating} A MCCB` : `${o.rating} A ${d.bs} fuse`
}

export interface Change {
  /** What it will be, and what it is now where there is anything to compare. */
  now: string
  was?: string
}

/** What is different about a circuit, in the words it is spoken of. `drawn`: it has cables on the plan. */
export function whatChanges(was: Circuit, now: Circuit, drawn = false): Change[] {
  const out: Change[] = []
  const put = (a: string | undefined, b: string) => void (a !== b && out.push({ now: b, was: a }))
  const cable = (c: Circuit) => `${sizeText({ type: c.cable, csa: c.csa, cpc: c.cpc })}${was.cable === now.cable ? '' : ` ${CABLE_TYPE[c.cable].short}`}`
  put(deviceText(was.ocpd), deviceText(now.ocpd))
  put(cable(was), cable(now))
  if (was.method !== now.method) put(was.method, `method ${now.method}`)
  if (now.ib !== undefined && was.ib !== now.ib) out.push({ now: `${now.ib} A load`, ...(was.ib === undefined ? {} : { was: `${was.ib} A` }) })
  if (now.lengthOverride !== undefined && was.lengthOverride !== now.lengthOverride)
    out.push({ now: `${now.lengthOverride} m ${now.kind === 'ring' ? 'round' : 'long'}`, ...(was.lengthOverride !== undefined ? { was: `${was.lengthOverride} m` } : drawn ? { was: 'what is drawn' } : {}) })
  if ((was.spurLength ?? 0) !== (now.spurLength ?? 0)) out.push({ now: now.spurLength ? `${now.spurLength} m spur` : 'no spur' })
  if (was.ambient !== now.ambient) out.push({ now: `${now.ambient} °C round it`, was: `${was.ambient} °C` })
  if ((was.groundTemp ?? 20) !== (now.groundTemp ?? 20)) out.push({ now: `ground at ${now.groundTemp} °C`, was: `${was.groundTemp ?? 20} °C` })
  if (was.grouped !== now.grouped) out.push({ now: now.grouped > 1 ? `${now.grouped} grouped together` : 'on its own', was: was.grouped > 1 ? `${was.grouped}` : 'on its own' })
  if (was.insulationMm !== now.insulationMm) out.push({ now: now.insulationMm ? `${now.insulationMm} mm in insulation` : 'none of it in insulation', was: `${was.insulationMm} mm` })
  if (was.rcd !== now.rcd) out.push({ now: now.rcd ? 'with an RCD' : 'with no RCD of its own' })
  if (was.maxVd !== now.maxVd && now.maxVd !== undefined) out.push({ now: `${now.maxVd} % volt drop allowed` })
  return out
}
export const changeText = (x: Change): string => (x.was === undefined ? x.now : `${x.now} instead of ${x.was}`)

/** What putting the figures on a circuit writes to it. On the one they came from, that is whatever was typed over; on any other, all that the answer rests on. */
export const boxesFor = (k: Kept, s: Sum, c: Circuit): Boxes => {
  const typed: Boxes = { ...k.rest, ...(s.f.ring ? k.ring : k.run) }
  return s.of?.id === c.id ? typed : { type: s.f.type, cable: s.f.cable, csa: s.f.csa, ...(s.f.given ? { amps: s.f.amps } : {}), ...typed, ...(k.from ? { ...clean(k.from.had.run), ...typed } : {}) }
}

/** What is typed about a circuit once the figures are on it. Whatever was left to the sum still is, so that another load finds another device and another size. */
export const typedOn = ({ f, v, auto }: Sum, which: Boxes): Run =>
  runOf({
    ...which, type: f.type, curve: f.curve, rating: v.rating || 0, cable: f.cable, method: f.method, csa: auto ? 0 : f.csa, cpc: auto ? undefined : f.cpc,
    // the load is in kilowatts or in amps, whichever was typed
    ...(which.kw === undefined ? {} : { amps: undefined }),
  })

/** The circuit as it would be with the figures on it. */
export function asItWouldBe(c: Circuit, s: Sum, which: Boxes): Circuit {
  const x = copyOf(c)
  putOn(x, s.f, which)
  return x
}

/** Circuits the figures could go on: a ring's on a ring, anything else's on anything else, and on as many phases. */
export const fits = (c: Circuit, f: Figures): boolean => (c.kind === 'ring') === f.ring && (c.phase === '3P') === f.three

/** Boards a circuit made from the figures could go on. */
export const boardsFor = (p: Project, f: Figures): Board[] => p.boards.filter((b) => !f.three || b.phases === 3)

/** A new circuit with the figures on it. Its length only where somebody gave one: otherwise it goes by what is drawn. */
export function addFrom(d: Project, boardId: ID, { f, v }: Sum): Circuit {
  const t = usualFor(f.kind)
  const c = addCircuit(d, boardId, t.id, { kind: f.kind, ...(f.three ? { phase: '3P' as const } : {}), rcd: f.rcd, rcdIdn: f.idn })
  if (f.kind === 'distribution') c.name = 'Sub-main'
  else if (f.kind === 'other') c.name = 'New circuit'
  if (f.ring) delete c.ib
  const { length: _, spur: _1, maxVd: _2, ground: _3, maxZs: _4, amps: _5, kw: _6, rcd: _7, ...rest } = v
  putOn(c, f, { ...rest, type: f.type, cable: f.cable, csa: f.csa, method: f.method, ...clean({ length: v.length, spur: v.spur, maxVd: v.maxVd, ground: v.ground, maxZs: v.maxZs, amps: f.given ? f.amps : undefined }) })
  return c
}

// ───────────────────────── A whole board, and what goes in a conduit ─────────────────────────

const SORT: Partial<Record<CircuitKind, LoadSort>> = { lighting: 'lighting', ring: 'sockets', radial: 'sockets', cooker: 'cooking', shower: 'shower' }
/** Which allowance a circuit comes under. Only a shop has one for motors. */
export const sortOf = (kind: CircuitKind, shop: boolean): LoadSort => SORT[kind] ?? (kind === 'motor' && shop ? 'motor' : 'full')

/** Every circuit of a board as a line of a maximum demand. On three phases, the ones on the phase that has the most. */
export function loadsOn(p: Project, b: Board): { loads: Load[]; fuse?: number; phase?: string } {
  const d = boardDemand(p, b.id)
  const phase = b.phases === 3 ? (['L1', 'L2', 'L3'] as const).reduce((a, x) => (d.perPhase[x] > d.perPhase[a] ? x : a)) : undefined
  const list = boardLoads(p, b.id)
  // chargers that turn themselves down count for what is left for them
  const managed = list.filter((x) => x.c.kind === 'ev' && x.c.loadManaged)
  const down = managed.length === d.managed.length ? new Map(managed.map((x, i) => [x.c.id, d.managed[i].amps])) : undefined
  const loads = list
    .filter((x) => x.used > 0 && (!phase || x.c.phase === '3P' || x.c.phase === phase))
    .map(({ c, all, used }): Load => {
      const sort = sortOf(c.kind, p.premises !== 'domestic')
      const socket = sort === 'cooking' && !!c.cookerSocket
      return { sort, name: c.name, n: 1, amps: to(down?.get(c.id) ?? (c.kind === 'fire' ? used : socket ? all - COOKER_SOCKET : all), 1), ...(socket ? { socket } : {}) }
    })
  return { loads, fuse: incomingRating(p, b.id), phase }
}

/** The singles of a circuit, all in the one conduit: a ring goes out and comes back. */
export function coresOf(c: Circuit): Core1[] {
  if (c.cable !== 'singles70' && c.cable !== 'singles90') return []
  const hot = c.cable === 'singles90'
  const live = coreFor(c.csa, hot)
  const earth = coreFor(c.cpc, hot)
  const ways = c.kind === 'ring' ? 2 : 1
  return [...(live ? [{ core: live.id, n: (c.phase === '3P' ? 4 : 2) * ways }] : []), ...(earth ? [{ core: earth.id, n: ways }] : [])]
}

/** The same sizes counted together. */
export function together(list: readonly Core1[]): Core1[] {
  const by = new Map<string, number>()
  for (const x of list) by.set(x.core, (by.get(x.core) ?? 0) + x.n)
  return [...by].map(([core, n]) => ({ core, n }))
}

// ───────────────────────── Going there and back ─────────────────────────

/** Open the panel of a circuit of the open job. The way back to the calculators comes with it. */
export const openCircuit = (id: ID): void => useStore.getState().jump({ screen: 'project', tab: 'circuits', labId: undefined, circuitDetail: id })

/** Open the calculators with a circuit's figures in them, and the way back to its panel. */
export function calculateFor(id: ID): void {
  const s = useStore.getState()
  const c = s.project?.circuits.find((x) => x.id === id)
  if (!s.project || !c) return
  openFigures()
  takeFrom(fromCircuit(s.project, c))
  usedLast('cable')
  const back = wayBack(s)
  s.setUi({ screen: 'tools', calc: 'cable', circuitDetail: undefined, from: { ...back, label: nameOf(s.project, c), ui: { ...back.ui, circuitDetail: id } } })
}
