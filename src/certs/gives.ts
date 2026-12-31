// What the job gives a certificate: who and where, the supply, its boards and circuits with their readings, and what was found.
// Only what somebody has put in or agreed to is given: figures worked out, and the ones a new job starts with, never are. Kept
// apart from the forms, so that certificates can be kept in step with the job without loading them.

import { CABLE_TYPE, isOpen, OCPD_TYPE, readingText } from '../elec/bs7671'
import { boardDemand, boardZdb, incomingRating, rcdOf, resultFor } from '../elec/calc'
import { findLevel } from '../elec/routes'
import { roomNameAt } from '../geom/geom'
import { inLines } from '../model/address'
import { BOARD_KIND_LABEL } from '../model/catalog'
import { isWritten, obsWhere, placeWords } from '../model/notes'
import { circuitRef } from '../model/ops'
import { anySaid, boardSaid, saidOf, ticked } from '../model/supply'
import type { Board, Circuit, ID, Observation, Project, ReadingKey, SupplyBox } from '../model/types'
import { pointCounts, scheduleBoards } from './covers'
import { mainBsOf } from './mainDevice'
import type { BoardSched, ObsRow, Row } from './schema'

const num = (v: number | undefined, dp = 2) => (v === undefined || !isFinite(v) ? '' : String(Number(v.toFixed(dp))))
/** A reading off the end of the tester's scale — an open circuit, an RCD that never tripped — is written as that, not as the figure it is kept as. */
export const measured = (kind: 'ohm' | 'ms', v: number | undefined, dp = kind === 'ms' ? 0 : 2) => (isOpen(v) ? readingText(kind, v) : num(v, dp))
const tick = (v: boolean | undefined) => (v === undefined ? '' : v ? '✓' : '✗')

/**
 * Insulation resistance as it is written on a schedule. Two places below
 * 10 MΩ, so that 0.96 never reads as a pass at 1; ">999" where the reading is
 * at or beyond the top of the instrument's range.
 */
export function irText(v: number | undefined): string {
  if (v === undefined || !isFinite(v)) return ''
  if (v >= 999) return '>999'
  return String(Number(v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)))
}

const WIRING: Record<string, string> = { te: 'A', multi70: 'A', singles70: 'B', singles90: 'B', swa70: 'F', swa90: 'G', multi90: 'O', fp: 'O' }

export function locationOf(p: Project, it: { buildingId: ID; levelId: ID; x: number; y: number; angle: number }): string {
  const loc = findLevel(p, it.buildingId, it.levelId)
  return placeWords(p, loc?.b, loc?.l, roomNameAt(loc?.l, it)).split(' · ').join(', ')
}

// ───────── What has been entered about the supply ─────────

/**
 * How much of the supply has been entered, as far as the project can tell.
 * A new job starts with figures for the calculations to run on (Ze 0.35 Ω,
 * Ipf 1.6 kA, a 100 A fuse …). Until somebody has put one in, or said that it
 * is what is there, it is nobody's finding.
 */
export function supplyState(p: Project): { known: boolean; ze: boolean; pfc: boolean; has: (k: SupplyBox) => boolean } {
  const s = p.supply
  return { known: anySaid(s), ze: saidOf(s, 'ze'), pfc: saidOf(s, 'pfc'), has: (k) => saidOf(s, k) }
}

/** What the project holds for the supply, whether or not it has been confirmed: offered by the check before issue, to be accepted by hand. */
export function supplyOffer(p: Project): Record<string, unknown> {
  const sup = p.supply
  const tt = sup.earthing === 'TT' || sup.earthing === 'IT'
  return {
    earthing: sup.earthing,
    ze: num(sup.ze),
    ipf: num(sup.pfc),
    supplyBs: sup.fuseBs,
    supplyType: sup.fuseType,
    supplyRating: String(sup.fuseRating),
    polaritySupply: sup.polarityConfirmed ? 'Yes' : '',
    meansEarthing: tt ? 'Installation earth electrode' : "Distributor's facility",
    earthMaterial: 'Copper',
    earthCsa: String(sup.earthCsa),
    bondMaterial: 'Copper',
    bondCsa: String(sup.bondCsa),
    bondWater: sup.bondWater,
    bondGas: sup.bondGas,
    bondOil: sup.bondOil,
    bondSteel: sup.bondSteel,
    bondOther: sup.bondOther,
  }
}

// ───────── Schedules ─────────

/** The type of a device: the letter of a breaker, and gG for a BS 88 fuse. The older fuses have none. */
const typeOf = (o: Circuit['ocpd']): string => (OCPD_TYPE[o.type].curves ? o.curve : o.type.startsWith('BS88') ? 'gG' : '')

export function circuitRow(p: Project, c: Circuit): Row {
  const r = resultFor(p, c)
  const t = c.test ?? {}
  const dev = OCPD_TYPE[c.ocpd.type]
  const board = p.boards.find((b) => b.id === c.boardId)
  const ring = c.kind === 'ring'
  // one of its own, or the board's where it has none, or one further up the supply
  const rcd = rcdOf(c, board, p)
  const main = rcd?.board ? board : rcd?.up && !rcd.up.circuit ? rcd.up.board : undefined
  const device = (rcd?.up?.circuit ?? c).ocpd
  // which of them are only the expected figures carried over: the boxes go by the same names here
  const exp = (t.expected ?? []).filter((k) => ring || (k !== 'r1' && k !== 'rn' && k !== 'r2')).join(',')
  /** A reading, or what was written down in place of one: N/A, or LIM for a limitation. */
  const read = (k: ReadingKey, v: number | undefined, kind: 'ohm' | 'ms' = 'ohm') => (v === undefined ? (t.marks?.[k] ?? '') : measured(kind, v))
  return {
    cid: c.id,
    tested: t.date ?? '',
    no: circuitRef(p, c),
    desc: c.name,
    wiring: WIRING[c.cable] ?? 'O',
    method: c.method,
    points: String(pointCounts(p).get(c.id) ?? ''),
    live: String(c.csa),
    cpc: String(c.cpc),
    maxT: r ? String(r.within) : '',
    bs: dev.bs,
    type: typeOf(c.ocpd),
    rating: String(c.ocpd.rating),
    ka: num(c.ocpd.ka || undefined),
    maxZs: num(r?.zsMax),
    rcdBs: !rcd ? 'N/A' : main ? mainBsOf(main) : device.type === 'RCBO' ? 'BS EN 61009' : 'BS EN 61008',
    rcdType: !rcd ? 'N/A' : (rcd.type ?? ''),
    rcdIdn: !rcd ? 'N/A' : String(rcd.idn ?? ''),
    rcdRating: !rcd ? 'N/A' : main ? String(main.mainRating ?? '') : device.type === 'RCBO' ? String(device.rating) : '',
    // ring readings belong to ring circuits only; anything left behind on another kind of circuit is not a result
    r1: ring ? read('r1', t.r1) : 'N/A',
    rn: ring ? read('rn', t.rn) : 'N/A',
    r2: ring ? read('r2', t.r2) : 'N/A',
    r1r2: read('r1r2', t.r1r2),
    r2only: read('r2only', t.r2only),
    // the test voltage is a finding too: printed only where it was recorded
    irV: (t.irLL !== undefined || t.irLE !== undefined) && t.irVolts ? String(t.irVolts) : '',
    irLL: irText(t.irLL) || (t.marks?.irLL ?? ''),
    irLE: irText(t.irLE) || (t.marks?.irLE ?? ''),
    pol: tick(t.polarity),
    zs: read('zs', t.zs),
    rcdMs: rcd ? read('rcdMs', t.rcdMs, 'ms') : 'N/A',
    rcdBtn: rcd ? tick(t.rcdButton) : 'N/A',
    afdd: c.afdd ? tick(t.afddButton) : 'N/A',
    remarks: t.remarks ?? '',
    ...(exp ? { exp } : {}),
  }
}

/** The boxes at the head of a board's schedule. */
export function boardSays(p: Project, b: Board): Row {
  const st = supplyState(p)
  const feeder = p.circuits.find((c) => c.id === b.fedBy)
  const from = feeder ? `${p.boards.find((x) => x.id === feeder.boardId)?.name ?? ''} circuit ${circuitRef(p, feeder)}` : 'Origin'
  const mainIsRcd = b.mainType === 'rcd'
  return {
    name: b.name,
    location: locationOf(p, b),
    suppliedFrom: from,
    phases: String(b.phases),
    zdb: zeAt(p, b),
    ipf: ipfAt(p, b),
    ocpdBs: feeder ? OCPD_TYPE[feeder.ocpd.type].bs : st.has('fuse') ? p.supply.fuseBs : '',
    ocpdType: feeder ? typeOf(feeder.ocpd) || 'N/A' : st.has('fuse') ? p.supply.fuseType : '',
    ocpdRating: feeder ? String(feeder.ocpd.rating) : st.has('fuse') ? String(p.supply.fuseRating) : '',
    rcdBs: mainIsRcd ? mainBsOf(b) : 'N/A',
    rcdType: mainIsRcd ? (b.mainRcdType ?? '') : 'N/A',
    rcdRating: mainIsRcd ? String(b.mainRating) : 'N/A',
    rcdIdn: mainIsRcd ? String(b.mainIdn ?? '') : 'N/A',
    // what a new board starts with is nobody's word that it is fitted
    spdType: !boardSaid(b) ? '' : b.spd ? b.spdType : 'N/A',
    spdStatus: b.spdOk && b.spd ? 'Operational' : b.spd || !boardSaid(b) ? '' : 'N/A',
    // the supply was confirmed at the origin; a board further on has to be checked for itself
    polarity: b.polarity || (!feeder && ticked(p.supply, 'polarityConfirmed')) ? 'Yes' : '',
    phaseSeq: b.phases === 3 ? (b.phaseSeq ? 'Yes' : '') : 'N/A',
  }
}

export function boardSchedule(p: Project, b: Board, scope?: readonly ID[]): BoardSched {
  const only = scope ? new Set(scope) : undefined
  return {
    id: b.id,
    f: boardSays(p, b),
    circuits: p.circuits
      .filter((c) => c.boardId === b.id && (!only || only.has(c.id)))
      .sort((a, c) => a.way - c.way)
      .map((c) => circuitRow(p, c)),
  }
}

/** One schedule for each board that should have one: every board for a whole installation, or only those with the chosen circuits. */
export const schedules = (p: Project, scope?: readonly ID[]): BoardSched[] => scheduleBoards(p, scope).map((b) => boardSchedule(p, b, scope))

/** The observations ready to go on a report: one with no code or no words yet is only begun. */
export function projectObservations(p: Project): ObsRow[] {
  return p.observations
    .filter((o) => isWritten(o) && o.code !== 'NOTE' && !o.resolved)
    .map((o) => obsRow(p, o))
}

/** A circuit where there is no schedule beside it to look it up in: with its board, where there is more than one to choose from. */
export function circuitWords(p: Project, c: Circuit): string {
  const b = p.boards.find((x) => x.id === c.boardId)
  const several = p.circuits.some((x) => x.boardId !== c.boardId)
  return `${several && b ? `${b.name}, circuit` : 'Circuit'} ${circuitRef(p, c)} ${c.name}`.trim()
}

/** An observation of the job, as it goes on a certificate. */
export function obsRow(p: Project, o: Observation): ObsRow {
  const c = o.circuitId ? p.circuits.find((x) => x.id === o.circuitId) : undefined
  return { oid: o.id, code: o.code, text: o.text, where: obsWhere(p, o), item: o.item ?? '', ...(c ? { circuit: circuitWords(p, c) } : {}) }
}

// ───────── Fields ─────────

/** Nominal line voltage of a three-phase supply: 400 V on a 230 V system, never the 398 the sum comes to. */
const lineVolts = (u0: number) => (u0 === 230 ? 400 : u0 === 240 ? 415 : Math.round(u0 * Math.sqrt(3)))

/** Whether a circuit is on a board, or on one that is fed from it. */
function isBehind(p: Project, id: ID, b: Board): boolean {
  const seen = new Set<ID>()
  for (let c = p.circuits.find((x) => x.id === id); c && !seen.has(c.id); ) {
    if (c.boardId === b.id) return true
    seen.add(c.id)
    const at = p.boards.find((x) => x.id === c!.boardId)
    c = p.circuits.find((x) => x.id === at?.fedBy)
  }
  return false
}

/**
 * The board with the main switch: the first one fed straight from the supply
 * that has circuits on it. A meter or an isolator drawn as a board is looked
 * past, to what comes after it. `covers`: the circuits that a certificate is
 * for, where it is not for all of them. A home with a unit of its own for a car
 * charger has two main switches, and theirs is the one that they are behind.
 */
export function mainBoard(p: Project, covers?: readonly ID[]): Board | undefined {
  const origin = p.boards.filter((b) => b.fedBy === 'origin')
  const after = (b: Board) => p.boards.filter((x) => p.circuits.some((c) => c.id === x.fedBy && c.boardId === b.id))
  const list = origin.flatMap((b) => (b.kind === 'meter' ? after(b) : [b]))
  const all = list.filter((b) => b.kind !== 'isolator')
  const theirs = covers && all.length > 1 ? all.filter((b) => covers.some((id) => isBehind(p, id, b))) : []
  const real = theirs.length ? theirs : all
  return real.find((b) => p.circuits.some((c) => c.boardId === b.id)) ?? real[0] ?? list[0] ?? origin[0] ?? p.boards[0]
}

/**
 * The estimated demand of everything fed from the supply, phase by phase where
 * there are three. Nothing where it comes to more than the supply or a main
 * switch is rated at: that is for the designer to assess.
 */
function originDemand(p: Project): number | undefined {
  const at = p.boards.filter((b) => b.fedBy === 'origin')
  const all = (at.length ? at : p.boards.slice(0, 1)).map((b) => ({ d: boardDemand(p, b.id), limit: incomingRating(p, b.id) }))
  if (!all.length || all.some((x) => x.limit !== undefined && x.d.diversified > x.limit)) return undefined
  const sum = (of: (d: (typeof all)[number]['d']) => number) => all.reduce((n, x) => n + of(x.d), 0)
  const total = p.supply.phases === 3 ? Math.max(sum((d) => d.perPhase.L1), sum((d) => d.perPhase.L2), sum((d) => d.perPhase.L3)) : sum((d) => d.diversified)
  return p.supply.fuseRating && total > p.supply.fuseRating ? undefined : total
}

/** What an RCD main switch took to trip: it is tested once, and written down for the circuits that have no other. The slowest of them, where they differ. */
function mainTrip(p: Project, main: Board): number | undefined {
  const ms = p.circuits.filter((c) => c.boardId === main.id && rcdOf(c, main)?.board).flatMap((c) => c.test?.rcdMs ?? [])
  return ms.length ? Math.max(...ms) : undefined
}

/**
 * What the job says for the boxes a certificate shares with it: who and where, the supply, and the main switch. Quick enough
 * to be asked at every key pressed, on the job as it is and as it was. The figures a new job starts with are not said by
 * anybody. The two forms with all the particulars get N/A for what this installation has nothing of. `covers`: the circuits it is
 * for, where that is not all of them.
 */
export function jobSays(p: Project, formId = '', covers?: readonly ID[]): Record<string, unknown> {
  const sup = p.supply
  const st = supplyState(p)
  const offer = supplyOffer(p)
  const none = formId === 'eic' || formId === 'eicr' ? 'N/A' : ''
  /** What the job holds for a box, where somebody has put it in or said that it is right. */
  const of = (k: SupplyBox, id: string) => (st.has(k) ? offer[id] : '')
  const yes = (v: boolean) => (v ? 'Yes' : '')
  const main = mainBoard(p, covers)
  const known = !!main && boardSaid(main)
  const three = sup.phases === 3
  const tt = sup.earthing === 'TT' || sup.earthing === 'IT'
  const rod = (v: string) => (tt ? v : st.has('earthing') ? none : '')
  const rcd = main?.mainType === 'rcd'
  const ofRcd = (v: number | undefined) => (rcd ? num(v, 0) : known ? none : '')
  const plain = known && !main.mainFuse && main.mainType === 'switch' ? none : ''
  return {
    clientName: p.client.name,
    clientAddress: inLines(p.client.address, p.client.postcode),
    clientPhone: p.client.phone,
    clientEmail: p.client.email,
    siteAddress: inLines(p.siteAddress, p.sitePostcode),
    occupier: p.occupier,
    premises: p.premises.charAt(0).toUpperCase() + p.premises.slice(1),
    jobRef: p.ref,
    earthing: of('earthing', 'earthing'),
    liveConductors: three ? '3-phase, 4-wire' : '1-phase, 2-wire',
    acdc: 'AC',
    u: three ? String(lineVolts(sup.u0)) : String(sup.u0),
    u0: String(sup.u0),
    freq: String(sup.frequency),
    dno: sup.dno,
    mpan: sup.mpan,
    ipf: st.pfc ? num(sup.pfc) : '',
    ze: st.ze ? measured('ohm', sup.ze) : '',
    zeHow: st.ze || st.pfc ? (sup.how ?? '') : '',
    supplyBs: of('fuse', 'supplyBs'),
    supplyType: of('fuse', 'supplyType'),
    supplyRating: of('fuse', 'supplyRating'),
    polaritySupply: yes(ticked(sup, 'polarityConfirmed')),
    meansEarthing: of('earthing', 'meansEarthing'),
    electrodeType: rod(sup.electrodeType),
    electrodeLocation: rod(sup.electrodeWhere ?? ''),
    electrodeRa: rod(measured('ohm', sup.electrodeRa, 1)),
    electrodeMethod: rod(''),
    earthMaterial: of('earthCsa', 'earthMaterial'),
    earthCsa: of('earthCsa', 'earthCsa'),
    earthVerified: yes(ticked(sup, 'earthChecked')),
    bondMaterial: of('bondCsa', 'bondMaterial'),
    bondCsa: of('bondCsa', 'bondCsa'),
    bondVerified: yes(ticked(sup, 'bondChecked')),
    bondWater: ticked(sup, 'bondWater'),
    bondGas: ticked(sup, 'bondGas'),
    bondOil: ticked(sup, 'bondOil'),
    bondSteel: ticked(sup, 'bondSteel'),
    bondOther: sup.bondOther,
    mainBs: known ? mainBsOf(main) : '',
    // single-phase main switches are double-pole; on three-phase it is three or four, and only the board itself says which
    mainPoles: known ? (main.mainPoles ? String(main.mainPoles) : main.phases === 1 ? '2' : '') : '',
    mainRating: known ? String(main.mainRating) : '',
    // a plain switch has no fuse in it, and nothing to set
    mainFuse: known ? (main.mainFuse ? String(main.mainFuse) : main.mainType === 'switch' ? none : '') : '',
    mainType: plain,
    mainKa: plain,
    mainVoltage: known ? (main.phases === 3 ? '400' : '230') : '',
    mainRcdType: main?.mainType === 'rcd' ? (main.mainRcdType ?? '') : ofRcd(undefined),
    mainIdn: ofRcd(main?.mainIdn),
    mainDelay: ofRcd(main?.mainDelay),
    mainRcdKa: ofRcd(undefined),
  }
}

/** What has to be worked out from the drawing, the circuits and their readings, for the same boxes. */
export function jobSums(p: Project, formId = '', covers?: readonly ID[]): Record<string, unknown> {
  const main = mainBoard(p, covers)
  const demand = originDemand(p)
  const trip = main?.mainType === 'rcd' ? measured('ms', mainTrip(p, main)) : main && boardSaid(main) && (formId === 'eic' || formId === 'eicr') ? 'N/A' : ''
  return {
    maxDemand: demand ? num(demand, 0) : '',
    maxDemandBasis: demand ? 'A (estimated after diversity)' : '',
    mainLocation: main ? locationOf(p, main) : '',
    mainTime: trip,
  }
}

/** The boxes a Minor Works certificate has for what a schedule keeps in columns. */
export const MW_BOX: Record<string, string> = { r1: 'ringR1', rn: 'ringRn', r2: 'ringR2', r1r2: 'r1r2', r2only: 'r2', irV: 'irV', irLL: 'irLL', irLE: 'irLE', pol: 'polarity', zs: 'zs', rcdMs: 'rcdMs', rcdBtn: 'rcdBtn', afdd: 'afddBtn', remarks: 'circuitRemarks' }

/** A reading at the board, or the supply's Ze where that was entered: a calculated Zdb is not a measurement. */
export function zeAt(p: Project, b: Board | undefined): string {
  const z = boardZdb(p, b)
  return z.source === 'measured' || (z.source === 'origin' && supplyState(p).ze) ? measured('ohm', z.z) : ''
}

/** The fault current read at a board, or at the supply where that is where it is fed from. */
export const ipfAt = (p: Project, b: Board): string => (b.ipf !== undefined ? num(b.ipf) : supplyState(p).pfc && !p.circuits.some((c) => c.id === b.fedBy) ? num(p.supply.pfc) : '')

/** Where a board is and what it is, for a form with one box for both. */
export const boardWhere = (p: Project, b: Board | undefined): string => (b ? [locationOf(p, b), BOARD_KIND_LABEL[b.kind]].filter(Boolean).join(' — ') : '')

const MAIN_SWITCH: Record<Board['mainType'], string> = { switch: 'Isolator', rcd: 'RCD', fuse: 'Switch-fuse', mcb: 'Other', mccb: 'Other' }
/**
 * The consumer unit as a report by eye describes it: where it is and what is in it, as that was put in on the job. What it
 * looked like is for whoever looked at it. `kinds`: what the form calls the devices, each with the standard it is known by.
 */
export function unitSays(p: Project, kinds: readonly string[]): Record<string, unknown> {
  const b = mainBoard(p)
  if (!b) return {}
  const on = p.circuits.filter((c) => c.boardId === b.id && !/^spare\b/i.test(c.name.trim())).map((c) => ({ c, dev: OCPD_TYPE[c.ocpd.type], bs: circuitRow(p, c).rcdBs, rcd: rcdOf(c, b, p) }))
  const kindOf = (bs: string) => kinds.find((k) => bs.startsWith(/\((.+)\)/.exec(k)?.[1] ?? '-')) ?? 'Other'
  /** Each thing that is said of any of the circuits, once. */
  const each = (of: (x: (typeof on)[number]) => unknown) => [...new Set(on.map(of))].filter(Boolean).map(String)
  const has = each((x) => kindOf(x.dev.bs))
  const main = boardSaid(b) ? MAIN_SWITCH[b.mainType] : ''
  const n = on.filter((x) => x.rcd).length
  return {
    dbWhere: boardWhere(p, b),
    mainSwitch: main,
    mainSwitchOther: main === 'Other' ? 'Circuit-breaker' : '',
    cuDevices: kinds.filter((k) => has.includes(k)).join('; '),
    cuDevicesOther: each((x) => kindOf(x.dev.bs) === 'Other' && x.dev.label).join(', '),
    cuBreakers: each((x) => kindOf(x.dev.bs) !== 'Other' && x.dev.curves && x.c.ocpd.curve).sort().join(', '),
    cuRcd: !on.length ? '' : n === on.length ? 'Every circuit' : n ? 'Some circuits' : 'None',
    cuRcdBs: each((x) => x.rcd && x.bs).join(', '),
    cuRcdIdn: each((x) => x.rcd?.idn).join(', '),
  }
}

/** Whether a board further up the supply has a surge device, or may have as nobody has said: what that one looks after is for whoever signs to say. */
function surgeAbove(p: Project, b: Board): boolean {
  const above = (x: Board) => p.boards.find((y) => y.id === p.circuits.find((c) => c.id === x.fedBy)?.boardId)
  const seen = [b]
  for (let up = above(b); up && !seen.includes(up); up = above(up)) {
    if (up.spd || !boardSaid(up)) return true
    seen.push(up)
  }
  return false
}

/** Values for a Minor Works certificate from one circuit. */
export function minorWorksValues(p: Project, circuitId: ID): Record<string, unknown> {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return {}
  const b = p.boards.find((x) => x.id === c.boardId)
  const row = circuitRow(p, c)
  const yes = (v: boolean | undefined) => (v === undefined ? '' : v ? 'Yes' : 'No')
  const rcd = rcdOf(c, b, p)
  /** One that does not apply is left empty: its box is not there to be filled in. */
  const own = (v: string) => (v === 'N/A' ? '' : v)
  return {
    dbRef: b?.name ?? '',
    dbWhere: boardWhere(p, b),
    circuitNo: row.no,
    circuitRef: c.name,
    devBs: row.bs,
    devType: row.type,
    devRating: row.rating,
    devKa: row.ka,
    ring: c.kind === 'ring' ? 'Yes' : 'No',
    rcdBs: own(row.rcdBs),
    rcdType: row.rcdType,
    rcdRating: own(row.rcdRating),
    rcdIdn: own(row.rcdIdn),
    // one that trips at 30 mA is not made with a time delay
    rcdDelay: rcd?.delayed ? String((rcd.up ? rcd.up.board : b)?.mainDelay ?? '') : rcd?.idn && rcd.idn <= 30 ? 'N/A' : '',
    afddFitted: c.afdd ? 'Yes' : 'No',
    spdFitted: !b || !boardSaid(b) ? '' : b.spd ? 'Yes' : surgeAbove(p, b) ? '' : 'No',
    spdType: b && boardSaid(b) && b.spd ? b.spdType : '',
    refMethod: c.method,
    wiringType: `${row.wiring} (${CABLE_TYPE[c.cable].short})`,
    liveCsa: row.live,
    cpcCsa: row.cpc,
    maxZs: row.maxZs,
    r1r2: row.r1r2,
    r2: row.r2only,
    ringR1: c.kind === 'ring' ? row.r1 : '',
    ringRn: c.kind === 'ring' ? row.rn : '',
    ringR2: c.kind === 'ring' ? row.r2 : '',
    irV: row.irV,
    irLL: row.irLL,
    irLE: row.irLE,
    polarity: yes(c.test?.polarity),
    zs: row.zs,
    rcdMs: rcd ? row.rcdMs : '',
    rcdBtn: rcd ? yes(c.test?.rcdButton) : '',
    afddBtn: c.afdd ? yes(c.test?.afddButton) : '',
    spdOk: b?.spd && b.spdOk ? 'Yes' : '',
    // among them, that a Zs was worked out and not measured
    circuitRemarks: row.remarks,
    ...(row.exp ? { exp: row.exp.split(',').map((k) => MW_BOX[k]).join(',') } : {}),
    ze: zeAt(p, b),
  }
}
