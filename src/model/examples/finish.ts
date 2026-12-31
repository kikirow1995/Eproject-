// What makes a build a finished one, by code: tested on a day, on the register with makes and dates, priced, certified, and
// written up day by day. All of it is done by the app's own functions, the way it is done for anybody, in the name of the
// made-up company in carter.ts.

import { freeze } from 'immer'
import { mayBeAbsent, onThisJob } from '../../certs/absent'
import { newCertificate } from '../../certs/autofill'
import { measuredAll, quickFixes } from '../../certs/check'
import { readingsMark } from '../../certs/covers'
import { addMonths } from '../../certs/due'
import { toRegister } from '../../certs/equipment'
import { formOf } from '../../certs/forms'
import { issueCert } from '../../certs/life'
import { allItems, askedFor, blank, boards, chkKey, type FormDef, mayBeUnsigned, partsOn, remKey, rolesOn, type Row, rows, sayKey, type SectionDef, sigKey, str } from '../../certs/schema'
import { boardDemand } from '../../elec/calc'
import { roomAt, roomForItem, v } from '../../geom/geom'
import { addTest } from '../assets'
import { whileStill } from '../../geom/still'
import { ALEX, day, pricesFor, ROBIN } from '../../tour/firm'
import { pointKind } from '../catalog'
import { fillReadings } from '../demo'
import { addNote } from '../notes'
import { connect, uid } from '../ops'
import { addPaper, addPart, setInvoiceStep, setPaid, setQuoteStep, sumsFor } from '../papers'
import { addPhoto, pictureIds } from '../photos'
import { logDay, startProgress } from '../progress'
import { makeInvoice, newLine, priceUp, quoteRows } from '../quote'
import { countFrom } from '../quotefor'
import { assetFrom, onRegister, shelfNow } from '../library'
import { asStyle } from '../openstyles'
import { addAssetOfType, nextAssetCode, putOnRegister, typeCode } from '../site'
import { migrate } from '../store'
import type { Asset, Building, Certificate, Circuit, Elec, Explain, ExplainStep, ID, Note, Photo, Project, Quote, Settings, Trade } from '../types'
import { NOT_HERE, SAYS } from './answers'
import { ALEXS } from './carter'
import type { Stands } from './furniture'
import { type Hand, HANDS } from './hands'

/** Nobody works on a Saturday or a Sunday here, nor at Christmas or on New Year’s Day. */
const works = (iso: string) => new Date(`${iso}T12:00:00`).getDay() % 6 !== 0 && !/-(12-2[56]|01-01)$/.test(iso)
/** So many working days one after another, the last of them at least that many days ago. */
export function workdays(ago: number, count: number): string[] {
  const out: string[] = []
  for (let n = ago; out.length < count; n++) if (works(day(-n))) out.unshift(day(-n))
  return out
}
/** The last working day that was at least that many days ago. */
export const workday = (ago: number): string => workdays(ago, 1)[0]
/** The first working day that is at least that many days away, for what is still to be done. */
export const workdayIn = (days: number): string => (works(day(days)) ? day(days) : workdayIn(days + 1))
/** Late in the afternoon of a day, for what is written up at the end of it. */
export const thatDay = (on: string): string => `${on}T16:00:00.000Z`

/** How many days ago that day of the log was, the first of them being 0. */
export const daysSince = (p: Project, i: number): number => Math.round((Date.parse(day(0)) - Date.parse(p.progress!.days[i].date)) / 86_400_000)

/** The things on a build by what they are called: every making of one has ids of its own. */
export const finder = (p: Project) => ({
  point: (label: string) => p.points.find((x) => x.label === label)!,
  circuit: (name: string) => p.circuits.find((x) => x.name === name)!,
  board: (name: string) => p.boards.find((x) => x.name === name)!,
  room: (name: string) => p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms)).find((x) => x.name === name)!,
})

/**
 * It is built, and wired: from here on only what is known of it changes. So it is as it is once it has been opened (the loft is there, and
 * everything out of doors is on the register), and its walls and its cables can no longer be moved. How a cable runs is then worked out
 * once, where it was worked out again for every sum there is: that made it take ten times as long.
 */
export function settled(p: Project): Project {
  const q = structuredClone(migrate(p))
  for (const x of [q.buildings, q.cables, q.switching, q.roads, q.ground]) if (x) freeze(x, true)
  return q
}

// ───────────────────────── tested ─────────────────────────

/** As it is when it has been wired and nobody has tested it yet: the example house comes with readings. */
export function untested(p: Project): void {
  for (const c of p.circuits) c.test = {}
  for (const x of p.points) x.test = {}
  for (const b of p.boards) for (const k of ['zdb', 'ipf', 'polarity', 'phaseSeq', 'spdOk'] as const) delete b[k]
}

/** What is said of the circuit that a fire alarm is on. */
export const ON_THE_LOOP = 'Marked: do not switch off. It feeds the panel. The detectors, the sounders and the call points are on the loop of the panel, and are drawn on this circuit with it.'

/** From the last thing on the loop of a fire alarm back to its panel, which is the first of them: with a break anywhere on it, what is past that is still reached from the other end. */
export function backToPanel(p: Project, circuitId: ID) {
  const on = p.points.filter((x) => x.circuitId === circuitId)
  connect(p, circuitId, { t: 'p', id: on.at(-1)!.id }, { t: 'p', id: on[0].id })
}

/** What a house like these takes from the sockets and the cooker, in amperes, by the names of their circuits. */
export const AT_HOME: Record<string, number> = { 'Sockets — ground floor': 20, 'Sockets — first floor': 10, Cooker: 26, 'Garage sockets': 10 }

/**
 * What is really on each circuit, where that is known, so that the sums go by it and not by the size of the breaker: the lights and the alarms by what
 * they take, and whatever is in `amps` by its name. A cable to another board carries what that board comes to, which the app works out by itself,
 * and a car charger turns itself down while the rest of the place wants the supply.
 */
export function knownLoads(p: Project, amps: Record<string, number> = {}): void {
  const feeds = new Set(p.boards.map((b) => b.fedBy))
  for (const c of p.circuits) {
    if (feeds.has(c.id)) delete c.ib
    if (c.kind === 'ev') c.loadManaged = true
    if (amps[c.name]) c.ib = amps[c.name]
    if (c.kind !== 'lighting' && c.kind !== 'fire') continue
    const watts = p.points.reduce((n, x) => n + (x.circuitId === c.id ? pointKind(x.kind).watts : 0), 0)
    c.ib = Math.max(0.5, Math.round((watts / p.supply.u0) * 10) / 10)
  }
}

/** What is measured where a supply comes in. Its neutral and its earth are the one conductor as far as there, so the most that can flow goes with the loop impedance, and with three phases it is twice that. */
export const comesIn = (ze: number, phases: 1 | 3 = 1) => ({ ze, pfc: Math.round((phases === 3 ? 46 : 23) / ze) / 100 })

/** Tested on a day, every circuit of it or those that `some` says, with the supply and the boards they are on. `high`: the one item that reads higher than it should. */
export function tested(p: Project, on: string, some?: (c: Circuit) => boolean, high?: ID): void {
  // no network is number 99, so this is nobody's supply
  Object.assign(p.supply, { polarityConfirmed: true, earthChecked: true, bondChecked: true, bondWater: true, bondGas: true, dno: 'Westbury Power Networks', mpan: `99 0012 ${p.ref.slice(2) || '0000'} 418` })
  // a main switch on three phases takes the neutral with it; one that trips is set to what it is rated at
  for (const b of p.boards) {
    if (b.phases === 3) b.mainPoles ??= 4
    if (b.mainType !== 'switch' && b.mainType !== 'rcd') b.mainFuse ??= b.mainRating
  }
  fillReadings(p, high, on, some)
  // only the panel of a fire alarm is on the mains. What is on its loop is drawn on the same circuit, and has nothing to be read there, however long the loop is
  for (const panel of p.points) {
    const alarm = panel.kind === 'fire-panel' && p.circuits.find((c) => c.id === panel.circuitId)
    if (!alarm || !panel.test.zs) continue
    for (const x of p.points) if (x.circuitId === alarm.id && x !== panel) x.test = {}
    Object.assign(alarm.test, { r1r2: panel.test.r1r2, zs: panel.test.zs })
  }
  // a board on one phase of a three-phase supply has that one behind it, and not all three
  if (p.supply.phases === 3) for (const b of p.boards) if (b.phases === 1 && b.ipf && b.zdb) b.ipf = comesIn(b.zdb).pfc
  // at the board where the supply comes in there is only the supply behind it
  for (const b of p.boards) if (b.fedBy === 'origin' && p.circuits.some((c) => c.boardId === b.id && c.test.date)) b.zdb ??= p.supply.ze
}

// ───────────────────────── certified ─────────────────────────

interface Certify {
  /** The circuits it is for. Without it, all of them. */
  scope?: ID[]
  /** What it is for, where it is for one thing on the register. */
  of?: ID
  /** Where the circuits are drawn, for one that is kept on a job with no drawing of its own. */
  from?: Project
  /** Who did the work, and signs for it. Without it, Alex. */
  by?: Hand
  /** Who it was given to, and signed to say so. */
  got?: Hand
  /** What a list asks after that is not here, beyond what can be told from the job. */
  none?: readonly string[]
  /** What is said on each line of its lists that the job does not say by itself. */
  lines?: (r: Row) => Partial<Row>
  /** Where a board is, by its name, where that is not on the drawing: one out of doors is in no room, and of some places there is no drawing. */
  stands?: Record<string, string>
}

/** The board that the supply comes in at, for these circuits or for all there are: on a job with a supply to each building, that of the building they are in. */
const comesInAt = (p: Project, scope?: ID[]) => p.boards.find((b) => b.fedBy === 'origin' && p.circuits.some((x) => x.boardId === b.id && (!scope || scope.includes(x.id))))

/** Begin a certificate, with what the job knows and whatever else is to be said, as far as it can be filled in before it is signed. `pick` is the form, or one cut of it. */
export function begun(p: Project, s: Settings, pick: string, says: Record<string, unknown>, { scope, of, from = p }: Certify = {}): Certificate {
  // the main switch that a certificate speaks of is that of the first board there is, so the one that this is about is put before the others for it
  const first = comesInAt(from, scope)
  const c = newCertificate(pick, first ? { ...from, boards: [first, ...from.boards.filter((b) => b !== first)] } : from, s, { ...(scope ? { scope } : {}), ...(of ? { of } : {}) })
  // it is still the job as it stands that it was filled from, and nothing in that has changed since
  if (c.pulled?.mark) c.pulled.mark = readingsMark(from, c.covers, c.formId)
  Object.assign(c.data, measuredAll(c.data), says)
  s.certSeq++
  p.certificates.push(c)
  return c
}

/** The job as far as a certificate has to do with it: these circuits, what is on them, and the buildings that they are in. */
function only(p: Project, scope?: ID[]): Project {
  if (!scope) return p
  const circuits = p.circuits.filter((c) => scope.includes(c.id))
  const points = p.points.filter((x) => x.circuitId && scope.includes(x.circuitId))
  const boards = p.boards.filter((b) => circuits.some((c) => c.boardId === b.id))
  const has = new Set([...points, ...boards].map((x) => x.buildingId))
  return { ...p, circuits, points, boards, buildings: p.buildings.filter((b) => has.has(b.id)), assets: p.assets.filter((a) => has.has(a.buildingId)) }
}

/** The special installations on a job, as a schedule has them listed. */
function specials(p: Project): string[] {
  const outside = new Set(p.buildings.filter((b) => b.grounds).map((b) => b.id))
  const ev = (x: { kind: string }) => /^ev/.test(x.kind)
  return [...(p.points.some(ev) ? ['Electric vehicle charging (Section 722)'] : []), ...(p.points.some((x) => outside.has(x.buildingId) && !ev(x)) ? ['Outdoor lighting (Section 714)'] : [])]
}

/** Go through a list: N/A for what is not there, and a tick for the rest. What a special installation is has to be said beside its item. */
function gone(c: Certificate, form: FormDef, sec: Extract<SectionDef, { kind: 'checklist' }>, job: Project, more: readonly string[] = []): void {
  const d = c.data
  const [special, eic] = [specials(job), c.formId === 'eic']
  const here = new Set([...(eic ? ['13.0'].slice(0, special.length) : ['7.1', '7.2'].slice(0, special.length)), ...(job.points.some((x) => x.kind === 'wap') ? ['16.0', '9.2'] : [])])
  const none = new Set([...(NOT_HERE[`${c.formId} ${sec.id}`] ?? []), ...more, ...mayBeAbsent(form, sec, d, job).flatMap((x) => x.items), ...(job.premises === 'domestic' ? [] : ['5.16'])])
  if (special.length && sec.items.some((i) => here.has(i.no))) {
    if (eic) d[remKey(sec.id, '13.0')] ??= special.join('; ')
    else special.forEach((x, i) => (d[sayKey(sec.id, ['7.1', '7.2'][i])] ??= x))
  }
  // it is asked which labels those are
  if (c.formId === 'eicr') d[remKey(sec.id, '4.12')] ??= 'Isolation, at the main switch'
  // where nothing was opened up to see how the cables run, that is not for anybody to tick
  const hidden = /\bcables\b/i.test(String(d.agreedLimitations ?? ''))
  for (const i of allItems(sec, d)) if (!i.head && !i.note) d[chkKey(sec.id, i.no)] ??= here.has(i.no) ? '✓' : none.has(i.no) ? 'N/A' : hidden && /see extent and limitations/.test(i.text) ? 'LIM' : (i.usual ?? '✓')
}

/** Where a light is that hangs over a door on the outside. It is in no room, so the job can say no more of it than which building. */
function overTheDoor(p: Project, pointId: string): string | undefined {
  const x = p.points.find((q) => q.id === pointId)
  const b = p.buildings.find((q) => q.id === x?.buildingId)
  const l = b?.levels.find((q) => q.id === x?.levelId)
  if (!x || !b || !l || b.grounds || roomForItem(l, x)) return undefined
  const room = [v(0, 0.4), v(0, -0.4), v(0.4, 0), v(-0.4, 0)].map((q) => roomAt(l, v(x.x + q.x, x.y + q.y))).find(Boolean)
  return room && `Outside the door of ${room.name === b.name ? b.name : `the ${room.name.toLowerCase()}, ${b.name}`}`
}

/** What a list says of a thing on it that there was nothing wrong with. */
const NOTHING_WRONG: Record<string, string> = { alarms: 'In good order', luminaires: 'None', fittings: 'None' }

/** Fill a certificate in, the way that whoever did the work would, sign it, and issue it on a day. */
export function issued(p: Project, s: Settings, pick: string, on: string, says: Record<string, unknown>, o: Certify = {}): Certificate {
  const c = begun(p, s, pick, says, o)
  const d = c.data
  const from = o.from ?? p
  const by: Hand = o.by ?? HANDS.alex
  const job = only(from, o.scope)
  // what is still wrong, as the report has it numbered
  const [report, open] = [c.formId === 'eicr', p.observations.filter((x) => !x.resolved)]
  const form = onThisJob(formOf(c)!, job)
  // what it can come to is what comes to the board that this is about
  const first = comesInAt(p, o.scope)
  const stands = o.stands?.[comesInAt(from, o.scope)?.name ?? '']
  if (stands) d.mainLocation = stands
  for (const sec of partsOn(form, d)) {
    if (sec.kind === 'fields')
      for (const f of askedFor(sec.fields, d)) {
        // what is not there to be bonded, a house with no oil pipes and no steel in it, was not left out: such a box is a tick or N/A
        if (f.type === 'check' && !d[f.id]) d[f.id] = f.na ? 'N/A' : false
        if (!blank(d[f.id])) continue
        const say = SAYS[f.id]
        if (f.id === 'maxDemand' && first) Object.assign(d, { maxDemand: String(Math.round(boardDemand(p, first.id).diversified)), maxDemandBasis: 'A (estimated after diversity)' })
        else if (say || f.usual) d[f.id] = typeof say === 'function' ? say(d) : (say ?? f.usual)
      }
    // of a list to choose from, only what was chosen is said
    if (sec.kind === 'checklist' && !sec.pick) gone(c, form, sec, job, o.none)
    // each alarm and each light on a list of them was tried; what is printed on an alarm is the month it has to be changed by, ten years after it was made
    if (sec.kind === 'table')
      for (const r of rows(d, sec.id)) {
        Object.assign(r, sec.fixed ? {} : o.lines?.(r))
        for (const col of sec.columns) {
          if (col.type === 'tick') r[col.id] ||= '✓'
          if (col.id === 'notes' && NOTHING_WRONG[sec.id]) r.notes ||= NOTHING_WRONG[sec.id]
        }
        r.location = overTheDoor(from, r.rid) ?? r.location
        if (sec.id === 'alarms') r.expiry ||= addMonths(p.assets.find((a) => a.pointId === r.rid)?.installed || on, 120).slice(0, 7).split('-').reverse().join('/')
      }
    if (sec.kind === 'boards')
      for (const { f, circuits } of boards(d)) {
        f.location = o.stands?.[f.name] ?? f.location
        for (const r of circuits) {
          const on = from.points.filter((x) => x.circuitId === r.cid)
          // the cable to another board serves the one thing, and so does the one to the panel of a fire alarm: what is on its loop is not on the mains
          if (blank(r.points) || on.some((x) => x.kind === 'fire-panel')) r.points = '1'
          // it is one or the other of the two that is read
          if (!blank(r.r1r2)) r.r2only ||= 'N/A'
          const n = report ? open.findIndex((o) => on.some((x) => o.on?.t === 'point' && o.on.id === x.id)) : -1
          if (n >= 0) r.remarks ||= `See observation ${n + 1}`
        }
        if (circuits.some((r) => r.wiring === 'O')) f.other ||= 'Fire-resistant cable'
        // a board right behind the fuse of the supply says the same of it as the box for that fuse does, and one behind a fuse of its own says what sort that is
        if (from.boards.find((b) => b.name === f.name)?.fedBy === 'origin' && d.supplyRating) f.ocpdRating = str(d.supplyRating)
        if (/^BS 88/.test(f.ocpdBs) && f.ocpdType === 'N/A') f.ocpdType = 'gG'
      }
    if (sec.kind === 'signatures')
      for (const r of rolesOn(sec, d)) {
        // a report has two names under it, whoever tested and whoever lets it out, and here that is the one person
        const who = r.id === 'customer' ? o.got : mayBeUnsigned(r) && !(report && r.id === 'authoriser') ? undefined : by
        // the firm stands beside the name, as it does once somebody has signed in the app
        if (who) Object.assign(d, { [sigKey(r.id, 'name')]: who.name, [sigKey(r.id, 'position')]: who.position, [sigKey(r.id, 'date')]: on, [sigKey(r.id, 'signature')]: who.signature, [sigKey(r.id, 'company')]: who.company ?? s.company.name })
      }
  }
  Object.assign(d, quickFixes(form, c, from, on).data)
  issueCert(p, c.id, s, formOf(c)!, [], on)
  // what it says of a thing on the register is on the record of that as well, as it is once one is issued in the app
  toRegister(p, c)
  Object.assign(c, { created: thatDay(on), updated: thatDay(on) })
  // on a job with nothing drawn there is nothing that it could have come from
  if (o.from) delete c.pulled
  if (c.pulled) c.pulled.at = thatDay(on)
  if (c.snapshot) c.snapshot.at = thatDay(on)
  return c
}

// ───────────────────────── on the register ─────────────────────────

/** What is on the plate of each thing, and how many months until it is looked at again, by what sort it is on the register. */
const PLATES: Record<string, { model: string; no: string; months: number }> = {
  'distribution-board': { model: 'Metal consumer unit', no: 'CU', months: 120 },
  'feeder-pillar': { model: 'Steel pillar, 100 A', no: 'FP', months: 60 },
  alarm: { model: 'Mains smoke alarm, linked', no: 'SA', months: 12 },
  'ev-point': { model: '7.4 kW, with its own cable', no: 'EV', months: 12 },
  'ev-post': { model: '7.4 kW post, one outlet', no: 'EP', months: 12 },
  'bollard-light': { model: 'LED bollard, 0.9 m', no: 'BL', months: 60 },
  'lighting-column': { model: 'LED column, 6 m', no: 'LC', months: 60 },
  'emergency-pack': { model: 'LED, 3 hours', no: 'EL', months: 12 },
  'fire-panel': { model: 'Four-zone panel', no: 'FP4', months: 6 },
  'comms-rack': { model: 'Wall cabinet, 9U', no: 'RK', months: 12 },
  ahu: { model: 'Roof air handler 1.2', no: 'AH', months: 12 },
  boiler: { model: 'Combi 30', no: 'CB30', months: 12 },
  machine: { model: '50 L, 2.2 kW', no: 'AC50', months: 12 },
  appliance: { model: '8 kg', no: 'WM8', months: 12 },
  'illuminated-sign': { model: 'LED sign, 0.9 m', no: 'SN', months: 60 },
  'draw-pit': { model: '600 x 600, steel cover', no: 'DP', months: 60 },
  gate: { model: 'Barrier arm, 4 m', no: 'GT', months: 12 },
  'access-panel': { model: 'Two-door controller', no: 'AC', months: 12 },
  other: { model: 'Wall unit, 3.5 kW', no: 'WU', months: 12 },
}

/**
 * A make, a model, a number and dates for everything on the register that `which` says, or for all of it. Furniture has none of these.
 * `when` says the day it was put in and, where it has been looked at since, the last time that was. What a thing has already is left as it is.
 */
export function plated(p: Project, when: (a: Asset, i: number) => { installed: string; last?: string; months?: number; model?: string }, which: (a: Asset) => boolean = () => true): void {
  // more than one job is made from the same house, and no two chargers have one number
  const first = 20400 + (Number(p.ref.slice(2)) % 100) * 100
  p.assets.forEach((a, i) => {
    if (!onRegister(a) || !which(a)) return
    const plate = PLATES[a.kind ?? 'other'] ?? PLATES.other
    const { installed, last = installed, months = plate.months, model } = when(a, i)
    Object.assign(a, {
      make: 'Oakfield',
      model: model ?? (a.elec?.watts ? `${a.elec.watts} W` : a.kind === 'alarm' ? `Mains ${/heat/i.test(a.name) ? 'heat' : /\bCO\b/.test(a.name) ? 'CO' : 'smoke'} alarm, linked` : plate.model),
      serial: `${a.lib ? 'OF' : plate.no}-${first + i * 37}`,
      installed,
      lastService: last,
      nextDue: addMonths(last, months),
      condition: 'good',
    } satisfies Partial<Asset>)
  })
}

/** How many months until the next test: what is carried about has the shortest. */
const AGAIN: Partial<Record<NonNullable<Elec['sort']>, number>> = { 'hand-held': 12, portable: 12, lead: 12, movable: 24 }
/** Every appliance out of the library that `which` says, tested on a day as what its plate says it is. */
export function plugsTested(p: Project, on: string, which: (a: Asset) => boolean = () => true): void {
  let i = 0
  for (const a of p.assets) {
    if (!a.elec || !which(a)) continue
    const { cls, fuse = 13, sort, plug } = a.elec
    const earth = cls === 'I' ? { earthOhm: Math.round((0.06 + (i++ % 6) * 0.01) * 100) / 100 } : {}
    // what is wired in has no plug on it, and no fuse in that
    const end = plug === false ? { fuse: 'N/A' } : { plug: true, fuse: String(fuse) }
    addTest(a, { date: on, cls, visual: true, lead: true, polarity: true, ...earth, irMOhm: 199, irV: 500, works: true, ...end, result: 'pass', by: ROBIN.name, note: '' }, (sort && AGAIN[sort]) ?? 48)
  }
}

/** The opening that a garage is drawn with has a door in it, which goes up. */
export function garageDoor(garage: Building): void {
  const [l] = garage.levels
  for (const o of l.openings) if (o.kind === 'gap') Object.assign(o, { kind: 'door', ...asStyle('sectional', l.height) })
}

/** On the register: the boards that `which` says, and whatever of these kinds is wired there. */
export function registered(p: Project, kinds: RegExp, which: (b: Project['boards'][number]) => boolean = () => true): void {
  for (const b of p.boards) if (which(b)) putOnRegister(p, { boardId: b.id })
  for (const x of p.points) if (kinds.test(x.kind)) putOnRegister(p, { pointId: x.id })
}

/**
 * Put things in the rooms of a storey (furniture.ts says which, and where), each as the library has it: what stands on something is as high
 * as that is, and what hangs on a wall as high as it does in most rooms. The library is there by now (index.ts waits for it). With no signal
 * it may not be, and the rooms are empty then.
 */
export function furnish(p: Project, buildingId: ID, levelId: ID, things: readonly Stands[]): void {
  for (const [id, x, y, back, h, w] of things) {
    const t = shelfNow().get(id)
    if (t?.spec.t !== 'model') continue
    const { kind, ...it } = assetFrom({ ...t, spec: t.spec })
    // whatever it is put on has been put in before it
    const under = t.spec.stands === 'top' ? p.assets.find((u) => u.levelId === levelId && isOver(u, x, y)) : undefined
    // its width runs along the wall at its back
    const a = addAssetOfType(p, { buildingId, levelId, x, y, h: h ?? (under ? under.h + under.ht : (t.spec.h ?? 0)), angle: back - Math.PI / 2 }, kind, { ...it, ...(w ? { w } : {}) })
    a.tag = nextAssetCode(p, buildingId, typeCode(a), a.id)
    // a cooker is wired in, and not plugged in
    if (id === 'oven' || id === 'hob-induction') Object.assign(a, { circuitId: p.points.find((q) => q.levelId === levelId && q.kind === 'cooker-outlet')?.circuitId, elec: a.elec && { ...a.elec, plug: false } } satisfies Partial<Asset>)
  }
}
/** What something that was there already looks like, how big it is and what is on its plate, as the library has it. */
export function asOnShelf(a: Asset, id: string): void {
  const t = shelfNow().get(id)
  if (t?.spec.t !== 'model') return
  const { lib, w, d, ht, elec } = assetFrom({ ...t, spec: t.spec })
  Object.assign(a, { lib, w, d, ht, ...(elec ? { elec } : {}) })
}
/** Whether a place on the plan is over a thing, whichever way round that is. */
function isOver(u: Asset, x: number, y: number): boolean {
  const [dx, dy, c, s] = [x - u.x, y - u.y, Math.cos(u.angle), Math.sin(u.angle)]
  return Math.abs(dx * c + dy * s) < u.w / 2 && Math.abs(dy * c - dx * s) < u.d / 2
}

// ───────────────────────── priced ─────────────────────────

interface Priced {
  title?: string
  intro: string
  /** What is charged for, line by line. Without it, it is counted from the drawing. */
  lines?: [text: string, price: number][]
  /** It is for what is only shown on the drawing so far. */
  shows?: true
  /** How many days ago it was sent, and accepted. */
  sent: number
  yes?: number
  /** Asked for on the way, before VAT, each on an invoice of its own, and how many days ago. All of them have been paid. */
  parts?: { part: 'deposit' | 'part'; text: string; net: number; asked: number }[]
  invoiced?: number
  /** The whole of it has been paid. */
  paid?: true
  /** The VAT on it, where it is not what the company charges most of the time. */
  vat?: number
}

/** Count something on the job as it stands. What is only shown on it takes long to count: it is counted once for a job that cannot change, and with its walls gone over once. */
const counting = <T>(p: Project, count: (still: Project) => T): T => whileStill(() => count(Object.freeze({ ...p })))
/** What Alex pays for everything that is on the drawing, or shown there, and how long each takes to fit. */
export const pricesOf = (p: Project): Trade['prices'] => counting(p, pricesFor)

/** A quote, with all that has come of it so far. It is Alex's, whoever opens it: worked out at Alex's prices, and paid to the company. */
export function priced(p: Project, t: Trade, o: Priced): Quote {
  const hisOwn = (q: Quote) => void (q.held && (q.held.by = ALEXS))
  const q = addPaper(p, 'quote', t, o.title)
  t.quoteSeq++
  q.intro = o.intro
  if (o.vat !== undefined) q.vat = o.vat
  if (o.shows) countFrom(p, q, 'shown')
  if (o.lines) {
    q.plain = true
    q.lines = o.lines.map(([text, price]) => ({ ...newLine(), text, price }))
  }
  const counted = counting(p, (x) => quoteRows(x, q))
  const now = () => priceUp(p, q, t.prices, counted)
  setQuoteStep(p, q, 'sent', now(), t, workday(o.sent))
  if (o.yes !== undefined) setQuoteStep(p, q, 'accepted', now(), t, workday(o.yes))
  for (const { part, text, net, asked } of o.parts ?? []) {
    const x = addPart(p, q, part, net, text, t)
    t.invoiceSeq++
    setInvoiceStep(p, x, 'sent', priceUp(p, x, t.prices), t, workday(asked))
    setPaid(p, x, x.invoice!.total, priceUp(p, x, t.prices), t)
    x.date = x.invoice!.date
    hisOwn(x)
  }
  if (o.invoiced !== undefined) {
    makeInvoice(q, t)
    t.invoiceSeq++
    setInvoiceStep(p, q, 'sent', sumsFor(p, q, 'invoice', t.prices), t, workday(o.invoiced))
  }
  if (o.paid) setPaid(p, q, q.invoice!.total, sumsFor(p, q, 'invoice', t.prices), t)
  hisOwn(q)
  return q
}

// ───────────────────────── written up ─────────────────────────

/** A day at work: how many were there, what was done, and how far on each stage was by the end of it, in the order they come. Those left off the end are as they were. */
export type Day = [people: number, notes: string, done: number[], holdUps?: string]

/** The daily log, and the stages with it: one working day after another, the last of them at least so many days ago. */
export function logged(p: Project, template: 'install' | 'alteration' | 'inspection', ago: number, days: readonly Day[], due: string): void {
  const dates = workdays(ago, days.length)
  const pr = startProgress(p, template)
  days.forEach(([people, notes, done, holdUps = ''], i) => {
    const day = logDay(p, { date: dates[i], engineer: i % 3 === 1 ? ROBIN.name : ALEX.name, hours: people * 8, people, notes, holdUps, stages: Object.fromEntries(done.map((n, k) => [pr.stages[k].id, n])) })
    // it says where those stand that moved on that day. The rest stand as they did, and on a site of fifty stages to say so every evening would be a tenth of all that there is to load
    const last = days[i - 1]?.[2] ?? []
    day.stages = Object.fromEntries(done.flatMap((n, k) => (n === (last[k] ?? 0) ? [] : [[pr.stages[k].id, n]])))
  })
  pr.start = dates[0]
  pr.due = due
  // its drawings are of how it stood on the last of them: the first ones, or, once it is all done, the ones of how it was left
  p.drawings = { by: ALEX.name, rev: pr.stages.every((x) => x.done >= 100) ? 'B' : 'A', date: dates.at(-1)! }
}

/** A stage of the work that goes on for some days: from which day of the job, for how many, what is done, and where that is, on a job in several parts. */
export type Spell = [from: number, long: number, what: string, where?: string]
const and = (list: readonly string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0])

/** The log of a job that many things go on at once in, a day after another: what was being done, where, and how far on each stage was by the evening. `held` says what they were kept waiting by, on which day. */
export function bySpells(long: number, spells: readonly Spell[], people: (going: readonly Spell[]) => number, held: Record<number, string> = {}): Day[] {
  return Array.from({ length: long }, (_, d) => {
    const going = spells.filter(([from, days]) => d >= from && d < from + days)
    const where = new Map<string, string[]>()
    for (const [, , what, at] of going) where.set(what, [...(where.get(what) ?? []), ...(at ? [at] : [])])
    const words = [...where].map(([what, at]) => `${what}${at.length ? ` in ${and(at)}` : ''}.`).join(' ')
    return [people(going), words || 'Tidied up, and measured for what comes next.', spells.map(([from, days]) => Math.max(0, Math.min(100, Math.round(((d + 1 - from) / days) * 20) * 5))), held[d]]
  })
}

type NoteOf = Pick<Note, 'text'> & Partial<Note>
/** Notes, each written on the last working day that is so many days ago or more, the newest first. What is done was done the working day after, but never later than yesterday. */
export function noted(p: Project, notes: readonly (NoteOf & { ago: number })[]): void {
  for (const { ago, ...n } of [...notes].sort((a, b) => b.ago - a.ago)) addNote(p, { by: ALEX.name, created: thatDay(workday(ago)), ...(n.done ? { doneAt: thatDay(workday(Math.max(1, ago - 1))) } : {}), ...n })
}

/** Every picture there is for the builds, by the name of its file in public/demos, and its size. */
const PICS = {
  // out of the four films: rooms and buildings as they were rendered for them
  'house-front': [1280, 721],
  'living-room': [716, 1080],
  chase: [1200, 504],
  'site-before': [1280, 540],
  street: [1280, 493],
  'harbour-front': [1280, 664],
  'harbour-night': [1280, 720],
  'db-2': [1120, 840],
  'office-floor': [1280, 680],
  // looked at in the app, by day and after dark
  'mill-yard': [1280, 720],
  'landing-light': [1200, 900],
  // drawn for the builds: a cable in the ground, their boards, and the plans the house was traced from
  trench: [1080, 720],
  'board-orchard': [1400, 1050],
  'board-close': [1400, 1050],
  'board-plot': [1400, 1050],
  'board-pillar': [1400, 1050],
  'board-mill': [1400, 1050],
  'plan-ground': [1600, 1100],
  'plan-first': [1600, 1100],
  // taken in the app, for the jobs that are explained
  'step-power': [1280, 800],
  'step-worktop': [1280, 800],
  'step-bedroom': [1280, 800],
  'step-pillar': [1280, 800],
  'step-panel': [1280, 800],
  'step-floor': [1280, 800],
  'step-bench': [1280, 800],
  'step-finder': [1280, 800],
  'step-yard': [1280, 800],
} satisfies Record<string, [w: number, h: number]>
export type PicFile = keyof typeof PICS
/** One goes by the name of its file, so that it is on the device once however often a build is opened. */
const picId = (file: PicFile): ID => `demo-${file}`
const sized = (file: PicFile) => ({ w: PICS[file][0], h: PICS[file][1] })
/** Which file each of the pictures on a build is, its photos and those of the steps that are explained: for `Made`. */
export const picsOf = (p: Project): Record<ID, string> => Object.fromEntries(pictureIds(p).map((id) => [id, `${id.slice(5)}.jpg`]))

export type Pic = [file: PicFile, on: Photo['on'], caption: string, ago: number]
export function photographed(p: Project, pics: readonly Pic[]): void {
  for (const [file, on, caption, ago] of pics) addPhoto(p, { id: picId(file), ...sized(file), on, caption, created: thatDay(workday(ago)) })
}

type Step = Pick<ExplainStep, 'view' | 'words' | 'marks'> & Partial<Pick<ExplainStep, 'on' | 'name' | 'at' | 'from' | 'done'>> & { file: PicFile }
/** A plan put under a storey, as one that has been brought in from the architect's drawing: `at` is where its middle comes on the plan, and `dots` how many of it there are to a metre. */
export function tracedFrom(level: Project['buildings'][number]['levels'][number], file: PicFile, at: { x: number; y: number }, dots: number, name: string): void {
  level.underlay = { photoId: picId(file), ...at, scale: 1 / dots, opacity: 0.6, ...sized(file), scaled: true, name }
}

/** A job explained one step at a time. */
export function explained(p: Project, name: string, ago: number, steps: readonly Step[], more: Partial<Explain> = {}): void {
  const at = thatDay(workday(ago))
  p.explains = [...(p.explains ?? []), { id: uid(), name, by: ALEX.name, created: at, updated: at, steps: steps.map(({ file, ...s }) => ({ id: uid(), pic: picId(file), ...sized(file), ...s })), ...more }]
}
