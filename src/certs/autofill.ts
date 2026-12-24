// Fill certificates from the project model, the recorded test results and
// the company settings. Only what someone has entered or confirmed is carried
// across: modelled expectations and the figures a new job starts with never are.

import { CABLE_TYPE, isOpen, OCPD_TYPE, readingText } from '../elec/bs7671'
import { boardDemand, boardZdb, incomingRating, rcdOf, resultFor } from '../elec/calc'
import { findLevel } from '../elec/routes'
import { roomForItem } from '../geom/geom'
import { circuitRef, defaultSupply, today as localToday, uid } from '../model/ops'
import type { Asset, Board, Certificate, CertTemplate, Circuit, ID, PatRecord, Project, ReadingKey, Settings, Supply } from '../model/types'
import { describeCircuits, pointCounts, readingsMark, scheduleBoards, takesCircuits } from './covers'
import { addMonths } from './due'
import { FORM } from './forms'
import { mainBsOf } from './mainDevice'
import { certNo, nextNumber } from './numbering'
import { putTemplate } from './templates'
import { BOARD_RESULTS, observations, OPTIONAL_ROLES, RESULT_COLS, sigKey, str, tblKey, type BoardSched, type FormDef, type ObsRow, type Row } from './schema'

const num = (v: number | undefined, dp = 2) => (v === undefined || !isFinite(v) ? '' : String(Number(v.toFixed(dp))))
/** A reading off the end of the tester's scale — an open circuit, an RCD that never tripped — is written as that, not as the figure it is kept as. */
const measured = (kind: 'ohm' | 'ms', v: number | undefined, dp = kind === 'ms' ? 0 : 2) => (isOpen(v) ? readingText(kind, v) : num(v, dp))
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
  const room = roomForItem(loc?.l, it)?.name
  return [room, loc?.l.name, p.buildings.length > 1 ? loc?.b.name : ''].filter(Boolean).join(', ')
}

// ───────── What has been entered about the supply ─────────

const START = defaultSupply()
const BASICS: (keyof Supply)[] = ['earthing', 'phases', 'u0', 'frequency', 'ze', 'pfc', 'fuseBs', 'fuseType', 'fuseRating', 'tailsCsa', 'earthCsa', 'bondCsa', 'bondOil', 'bondSteel', 'bondOther', 'electrodeType', 'electrodeRa']

/**
 * How much of the supply has been entered, as far as the project can tell.
 * A new job starts with figures for the calculations to run on (Ze 0.35 Ω,
 * Ipf 1.6 kA, a 100 A fuse …). Until something has been changed they are
 * nobody's findings, and Ze and Ipf still at their starting values are never
 * taken as readings. A `confirmed` mark on the supply, where a project carries
 * one, settles it.
 */
export function supplyState(p: Project): { known: boolean; ze: boolean; pfc: boolean } {
  const s = p.supply as Supply & { confirmed?: boolean }
  if (s.confirmed === true) return { known: true, ze: true, pfc: true }
  const same = BASICS.every((k) => s[k] === START[k])
  // no ticks, as a job starts now — or all three, as jobs used to start
  const ticks = [s.polarityConfirmed, s.bondWater, s.bondGas]
  const untouched = same && (ticks.every((t) => !t) || ticks.every(Boolean))
  return { known: !untouched, ze: s.ze !== START.ze, pfc: s.pfc !== START.pfc }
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
    maxT: r ? String(r.time) : '',
    bs: dev.bs,
    type: dev.curves ? c.ocpd.curve : c.ocpd.type.startsWith('BS88') ? 'gG' : '',
    rating: String(c.ocpd.rating),
    ka: String(c.ocpd.ka),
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

export function boardSchedule(p: Project, b: Board, scope?: readonly ID[]): BoardSched {
  const z = boardZdb(p, b)
  const st = supplyState(p)
  const only = scope ? new Set(scope) : undefined
  const feeder = p.circuits.find((c) => c.id === b.fedBy)
  const from = feeder ? `${p.boards.find((x) => x.id === feeder.boardId)?.name ?? ''} circuit ${circuitRef(p, feeder)}` : 'Origin'
  const mainIsRcd = b.mainType === 'rcd'
  return {
    id: b.id,
    f: {
      name: b.name,
      location: locationOf(p, b),
      suppliedFrom: from,
      phases: String(b.phases),
      // a reading taken at the board, or the supply's Ze where that has been entered — never a calculated figure
      zdb: z.source === 'measured' || (z.source === 'origin' && st.ze) ? measured('ohm', z.z) : '',
      ipf: b.ipf !== undefined ? num(b.ipf) : !feeder && st.pfc ? num(p.supply.pfc) : '',
      ocpdBs: feeder ? OCPD_TYPE[feeder.ocpd.type].bs : st.known ? p.supply.fuseBs : '',
      ocpdRating: feeder ? String(feeder.ocpd.rating) : st.known ? String(p.supply.fuseRating) : '',
      rcdBs: mainIsRcd ? mainBsOf(b) : 'N/A',
      rcdType: mainIsRcd ? (b.mainRcdType ?? '') : 'N/A',
      rcdRating: mainIsRcd ? String(b.mainRating) : 'N/A',
      rcdIdn: mainIsRcd ? String(b.mainIdn ?? '') : 'N/A',
      spdType: b.spd ? b.spdType : 'N/A',
      spdStatus: b.spd ? '' : 'N/A',
      // the supply was confirmed at the origin; a board further on has to be checked for itself
      polarity: !feeder && st.known && p.supply.polarityConfirmed ? 'Yes' : '',
      phaseSeq: b.phases === 3 ? '' : 'N/A',
    },
    circuits: p.circuits
      .filter((c) => c.boardId === b.id && (!only || only.has(c.id)))
      .sort((a, c) => a.way - c.way)
      .map((c) => circuitRow(p, c)),
  }
}

/** One schedule for each board that should have one: every board for a whole installation, or only those with the chosen circuits. */
export const schedules = (p: Project, scope?: readonly ID[]): BoardSched[] => scheduleBoards(p, scope).map((b) => boardSchedule(p, b, scope))

export function projectObservations(p: Project): ObsRow[] {
  return p.observations
    .filter((o) => o.code !== 'NOTE' && !o.resolved)
    .map((o) => ({ oid: o.id, code: o.code, text: o.text, where: o.where || (o.buildingId && o.levelId && o.x !== undefined ? locationOf(p, { buildingId: o.buildingId, levelId: o.levelId, x: o.x, y: o.y ?? 0, angle: 0 }) : ''), item: '' }))
}

// ───────── Fields ─────────

/** Nominal line voltage of a three-phase supply: 400 V on a 230 V system, never the 398 the sum comes to. */
const lineVolts = (u0: number) => (u0 === 230 ? 400 : u0 === 240 ? 415 : Math.round(u0 * Math.sqrt(3)))

/**
 * The board with the main switch: the first one fed straight from the supply
 * that has circuits on it. A meter or an isolator drawn as a board is looked
 * past, to what comes after it.
 */
function mainBoard(p: Project): Board | undefined {
  const origin = p.boards.filter((b) => b.fedBy === 'origin')
  const after = (b: Board) => p.boards.filter((x) => p.circuits.some((c) => c.id === x.fedBy && c.boardId === b.id))
  const list = origin.flatMap((b) => (b.kind === 'meter' ? after(b) : [b]))
  const real = list.filter((b) => b.kind !== 'isolator')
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

/** Values every form can draw on, keyed by the shared field ids. */
export function commonValues(p: Project, s: Settings): Record<string, unknown> {
  const sup = p.supply
  const st = supplyState(p)
  const offer = supplyOffer(p)
  const known = (k: string) => (st.known ? offer[k] : typeof offer[k] === 'boolean' ? false : '')
  const main = mainBoard(p)
  const three = sup.phases === 3
  const tt = sup.earthing === 'TT' || sup.earthing === 'IT'
  const demand = originDemand(p)
  const address = [p.siteAddress, p.sitePostcode].filter(Boolean).join('\n')
  const prem = p.premises.charAt(0).toUpperCase() + p.premises.slice(1)
  const rcdMain = main?.mainType === 'rcd'
  return {
    clientName: p.client.name,
    clientAddress: [p.client.address, p.client.postcode].filter(Boolean).join('\n'),
    clientPhone: p.client.phone,
    clientEmail: p.client.email,
    siteAddress: address,
    occupier: p.occupier,
    premises: prem,
    earthing: known('earthing'),
    liveConductors: three ? '3-phase, 4-wire' : '1-phase, 2-wire',
    acdc: 'AC',
    u: three ? String(lineVolts(sup.u0)) : String(sup.u0),
    u0: String(sup.u0),
    freq: String(sup.frequency),
    ipf: st.pfc ? num(sup.pfc) : '',
    ze: st.ze ? measured('ohm', sup.ze) : '',
    supplyBs: known('supplyBs'),
    supplyType: known('supplyType'),
    supplyRating: known('supplyRating'),
    polaritySupply: known('polaritySupply'),
    meansEarthing: known('meansEarthing'),
    electrodeType: tt ? sup.electrodeType : '',
    electrodeRa: tt ? measured('ohm', sup.electrodeRa, 1) : '',
    maxDemand: demand ? num(demand, 0) : '',
    maxDemandBasis: demand ? 'A (estimated after diversity)' : '',
    earthMaterial: known('earthMaterial'),
    earthCsa: known('earthCsa'),
    bondMaterial: known('bondMaterial'),
    bondCsa: known('bondCsa'),
    bondWater: known('bondWater'),
    bondGas: known('bondGas'),
    bondOil: known('bondOil'),
    bondSteel: known('bondSteel'),
    bondOther: known('bondOther'),
    mainLocation: main ? locationOf(p, main) : '',
    mainBs: main ? mainBsOf(main) : '',
    // single-phase main switches are double-pole; on three-phase it is three or four, and only the board itself says which
    mainPoles: main && main.phases === 1 ? '2' : '',
    mainRating: main ? String(main.mainRating) : '',
    mainVoltage: main ? (main.phases === 3 ? '400' : '230') : '',
    mainIdn: rcdMain ? String(main.mainIdn ?? '') : '',
    mainDelay: rcdMain && main.mainDelay !== undefined ? String(main.mainDelay) : '',
    instMft: s.instruments.mft,
    instContinuity: s.instruments.continuity,
    instInsulation: s.instruments.insulation,
    instLoop: s.instruments.loop,
    instRcd: s.instruments.rcd,
    instElectrode: s.instruments.electrode,
    schedInspections: '1',
    jobRef: p.ref,
  }
}

/** The boxes a Minor Works certificate has for what a schedule keeps in columns. */
export const MW_BOX: Record<string, string> = { r1: 'ringR1', rn: 'ringRn', r2: 'ringR2', r1r2: 'r1r2', r2only: 'r2', irV: 'irV', irLL: 'irLL', irLE: 'irLE', pol: 'polarity', zs: 'zs', rcdMs: 'rcdMs', rcdBtn: 'rcdBtn', afdd: 'afddBtn', remarks: 'circuitRemarks' }

/** Values for a Minor Works certificate from one circuit. */
export function minorWorksValues(p: Project, circuitId: ID): Record<string, unknown> {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return {}
  const b = p.boards.find((x) => x.id === c.boardId)
  const row = circuitRow(p, c)
  const z = boardZdb(p, b)
  const st = supplyState(p)
  const yes = (v: boolean | undefined) => (v === undefined ? '' : v ? 'Yes' : 'No')
  const rcd = rcdOf(c, b, p)
  return {
    dbRef: b ? `${b.name} — ${locationOf(p, b)}` : '',
    circuitRef: `${row.no}. ${c.name}`,
    devBs: row.bs,
    devType: row.type,
    devRating: row.rating,
    devKa: row.ka,
    rcdBs: row.rcdBs === 'N/A' ? '' : row.rcdBs,
    rcdType: row.rcdType,
    rcdIdn: row.rcdIdn === 'N/A' ? '' : row.rcdIdn,
    rcdDelay: rcd?.delayed ? String((rcd.up ? rcd.up.board : b)?.mainDelay ?? '') : '',
    afddFitted: c.afdd ? 'Yes' : 'No',
    spdFitted: b?.spd ? 'Yes' : 'No',
    refMethod: c.method,
    wiringType: `${row.wiring} (${CABLE_TYPE[c.cable].short})`,
    liveCsa: row.live,
    cpcCsa: row.cpc,
    maxZs: row.maxZs,
    r1r2: row.r1r2,
    r2: row.r2only,
    ringR1: row.r1,
    ringRn: row.rn,
    ringR2: row.r2,
    irV: row.irV,
    irLL: row.irLL,
    irLE: row.irLE,
    polarity: yes(c.test?.polarity),
    zs: row.zs,
    rcdMs: row.rcdMs,
    rcdBtn: row.rcdBtn === 'N/A' ? 'N/A' : yes(c.test?.rcdButton),
    afddBtn: c.afdd ? yes(c.test?.afddButton) : 'N/A',
    // among them, that a Zs was worked out and not measured
    circuitRemarks: row.remarks,
    ...(row.exp ? { exp: row.exp.split(',').map((k) => MW_BOX[k]).join(',') } : {}),
    // a reading at the board, or the supply's Ze where that was entered: a calculated Zdb is not a measurement
    ze: z.source === 'measured' || (z.source === 'origin' && st.ze) ? measured('ohm', z.z) : '',
  }
}

export function fieldIds(form: FormDef): Set<string> {
  const ids = new Set<string>()
  for (const sec of form.sections) if (sec.kind === 'fields') for (const f of sec.fields) ids.add(f.id)
  return ids
}

/**
 * What one circuit gives a form that names a circuit, in that form's own
 * boxes and nothing else: the same box id means different things on
 * different forms.
 */
export function circuitValues(form: FormDef, p: Project, circuitId: ID): Record<string, unknown> {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return {}
  const b = p.boards.find((x) => x.id === c.boardId)
  const ref = circuitRef(p, c)
  const device = `${c.ocpd.type}${OCPD_TYPE[c.ocpd.type].curves ? ` ${c.ocpd.curve}${c.ocpd.rating}` : ` ${c.ocpd.rating}`} A`
  const vals: Record<string, unknown> =
    form.id === 'meiwc'
      ? minorWorksValues(p, circuitId)
      : form.id === 'ev'
        ? { circuitRef: `${ref}. ${c.name}`, devRating: device, liveCsa: `${CABLE_TYPE[c.cable].short} ${c.csa} mm²` }
        : { circuitRef: `${b ? `${b.name} · ` : ''}${ref}. ${c.name}`, dbRef: b ? `${b.name}, way ${ref} (${device})` : '' }
  const ids = fieldIds(form)
  return Object.fromEntries(Object.entries(vals).filter(([k]) => ids.has(k)))
}

/** The test record that counts as an appliance's last: the latest by date, whatever order they were typed in. */
export function latestPat(a: Pick<Asset, 'pat'>): PatRecord | undefined {
  let last: PatRecord | undefined
  for (const r of a.pat) if (!last || r.date > last.date) last = r
  return last
}

/** How far back an appliance's test still counts as part of this visit. */
const VISIT_MONTHS = 1

function tableSeeds(form: FormDef, p: Project): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (form.id === 'pat') {
    const since = addMonths(localToday(), -VISIT_MONTHS)
    out[tblKey('items')] = p.assets
      .filter((a) => a.category === 'appliance')
      .map((a) => {
        const last = latestPat(a)
        // the item always, its results only where it has just been tested: an old pass is not a pass today
        const now = last && last.date >= since ? last : undefined
        return {
          rid: a.id,
          tag: a.tag,
          desc: [a.name, a.make, a.model].filter(Boolean).join(' '),
          location: locationOf(p, a),
          cls: last?.cls ?? '',
          date: now?.date ?? '',
          visual: now ? (now.visual ? '✓' : '✗') : '',
          earth: measured('ohm', now?.earthOhm),
          ir: irText(now?.irMOhm),
          fuse: '',
          result: now ? (now.result === 'pass' ? 'Pass' : 'Fail') : '',
          notes: now?.note ?? '',
        }
      })
  }
  if (form.id === 'fire-domestic') {
    const kinds: Record<string, string> = { smoke: 'Optical smoke', heat: 'Heat', co: 'Carbon monoxide' }
    out[tblKey('alarms')] = p.points.filter((x) => kinds[x.kind]).map((x) => ({ rid: x.id, location: locationOf(p, x), type: kinds[x.kind], make: '', expiry: '', tested: '', linked: '' }))
  }
  if (form.id === 'el-completion' || form.id === 'el-periodic') {
    out[tblKey('luminaires')] = p.points.filter((x) => x.kind === 'emergency-light' || x.kind === 'exit-sign').map((x, i) => ({ rid: x.id, ref: `EL${i + 1}`, location: locationOf(p, x), type: x.label || (x.kind === 'exit-sign' ? 'Exit sign' : 'Emergency luminaire'), func: '', duration: '', notes: '' }))
  }
  if (form.id === 'ev') {
    const a = p.assets.find((x) => x.category === 'ev')
    const c = p.circuits.find((x) => x.kind === 'ev')
    if (a) Object.assign(out, { evMake: a.make, evModel: a.model, evSerial: a.serial, evLocation: locationOf(p, a) })
    if (c) Object.assign(out, circuitValues(form, p, c.id))
  }
  if (form.id === 'fire-install' || form.id === 'fire-commission' || form.id === 'fire-service') {
    const a = p.assets.find((x) => x.category === 'fire')
    if (a) Object.assign(out, { panel: [a.make, a.model].filter(Boolean).join(' ') || a.name, panelLocation: locationOf(p, a) })
  }
  return out
}

/** What the app writes for the work itself: the kind of work, and what it covers. Both follow from the circuits chosen. */
export function wording(form: FormDef, p: Project, scope?: readonly ID[]): Record<string, string> {
  const out: Record<string, string> = {}
  const put = (lead: string) => {
    const text = describeCircuits(p, scope, lead)
    if (text) out.extent = text
  }
  if (form.id === 'eic') {
    out.workType = scope ? 'Addition to an existing installation' : 'New installation'
    put(scope ? 'New circuits —' : 'New installation —')
  }
  if (form.id === 'eicr' && scope) put('Limited to —')
  if (form.id === 'meiwc' && scope?.length) put('Work on —')
  return out
}

/**
 * Everything the project can tell a form, for a new certificate or a refresh.
 * `scope` is the circuits the certificate is for; leave it out for the whole
 * installation. No dates are put in: a date is the day something was done,
 * not the day the form was opened.
 */
export function autofill(form: FormDef, p: Project, s: Settings, scope?: readonly ID[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const part = takesCircuits(form.id) ? scope : undefined
  const common = commonValues(p, s)
  const ids = fieldIds(form)
  for (const sec of form.sections) {
    if (sec.kind === 'boards') out.boards = schedules(p, part)
    if (sec.kind === 'observations') out.obs = projectObservations(p)
  }
  for (const [k, v] of Object.entries(common)) if (ids.has(k) && v !== '' && v !== undefined && v !== false) out[k] = v
  for (const [k, v] of Object.entries(tableSeeds(form, p))) if (v !== '' && v !== undefined) out[k] = v
  Object.assign(out, wording(form, p, part))
  if (form.id === 'meiwc' && part?.length) for (const [k, v] of Object.entries(minorWorksValues(p, part[0]))) if (v !== '' && v !== undefined) out[k] = v
  return out
}

/** What the project gave, to keep with the certificate: a copy of its own, without the boxes it had nothing for. */
export function gave(fresh: Record<string, unknown>): Record<string, unknown> {
  const drop = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(drop)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== false).map(([k, x]) => [k, drop(x)]))
    return v
  }
  return drop(fresh) as Record<string, unknown>
}

/** Boxes outside the schedules that hold a reading taken on the day. */
export const DAY_READINGS = new Set(['ze', 'ipf', 'electrodeRa', 'polaritySupply', 'mainTime'])

/** The schedules with every reading and result taken out. "N/A" stays: what a circuit does not have it still does not have. */
export function withoutReadings(list: readonly BoardSched[]): BoardSched[] {
  const wipe = (r: Row, results: ReadonlySet<string>): Row => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'tested' || k === 'exp' || (results.has(k) && v.trim() !== 'N/A') ? '' : v]))
  return list.map((b) => ({ ...b, f: wipe(b.f, BOARD_RESULTS), circuits: b.circuits.map((r) => wipe(r, RESULT_COLS)) }))
}

/** Codes on a report that have to be put right, or looked into, before the installation can be called safe. */
export const TO_PUT_RIGHT = new Set(['C1', 'C2', 'FI'])

/** What a report leaves to be put right, to start the confirmation that it has been. */
export function remedialValues(report: Certificate, p: Project): Record<string, unknown> {
  const d = report.data
  const inspector = str(d[sigKey('inspector', 'name')])
  return {
    clientName: d.clientName,
    clientPhone: d.clientPhone,
    siteAddress: d.siteAddress,
    reportNo: certNo(report),
    reportDate: report.issued ?? '',
    reportBy: [inspector, report.snapshot?.company.name, report.file?.by].filter(Boolean).join(', '),
    [tblKey('works')]: observations(d)
      .filter((o) => TO_PUT_RIGHT.has(o.code))
      .map((o) => ({ rid: o.oid ?? '', code: o.code, item: o.item, fault: [o.text, o.where].filter(Boolean).join(' — '), done: o.oid && p.observations.find((x) => x.id === o.oid)?.resolved ? '✓' : '', how: '', date: '', cert: '' })),
  }
}

/** The report a confirmation of remedial work would follow from, where nobody has said: the last one issued. */
const lastReport = (p: Project): Certificate | undefined => p.certificates.filter((c) => c.formId === 'eicr' && c.status === 'issued' && !c.replacedBy).sort((a, b) => (b.issued ?? '').localeCompare(a.issued ?? ''))[0]

export interface Start {
  /** The circuits it is for. Left out: the whole installation. */
  scope?: readonly ID[]
  /** A new inspection of a job tested before: the readings in the project are left off. */
  afresh?: boolean
  /** The report it follows from. */
  about?: Certificate
  /** How it is to be filled in where the job does not say. */
  template?: CertTemplate
}

/**
 * A new certificate for the job. Its number is one more than anything this
 * job or this device has used; whoever puts it into the project moves the
 * device's count on. Names are offered from Settings, but nothing is signed
 * and nothing is dated.
 */
export function newCertificate(formId: string, p: Project, s: Settings, opts: Start = {}): Certificate {
  const form = FORM[formId]
  const now = new Date().toISOString()
  const scope = takesCircuits(formId) && opts.scope ? [...opts.scope] : undefined
  const data = autofill(form, p, s, scope)
  const got = gave(data)
  if (opts.afresh) {
    if (data.boards) data.boards = withoutReadings(data.boards as BoardSched[])
    for (const id of DAY_READINGS) delete data[id]
  }
  const about = formId === 'remedial' ? (opts.about ?? lastReport(p)) : undefined
  if (about) for (const [k, v] of Object.entries(remedialValues(about, p))) if (v !== '' && v !== undefined) data[k] = v
  if (opts.template?.formId === formId) putTemplate(form, data, opts.template, { fresh: true })
  const eng = s.engineers[0]
  if (eng)
    for (const sec of form.sections)
      if (sec.kind === 'signatures')
        for (const r of sec.roles) {
          if (OPTIONAL_ROLES.has(r.id)) continue
          data[sigKey(r.id, 'name')] = eng.name
          data[sigKey(r.id, 'position')] = eng.position
        }
  const cert: Certificate = { id: uid(), formId, number: nextNumber(form.prefix, p.certificates, s.certSeq).number, status: 'draft', created: now, updated: now, data }
  if (scope) cert.covers = scope
  if (about) cert.about = about.id
  cert.pulled = { at: now, mark: takesCircuits(formId) ? readingsMark(p, scope, formId) : '', got, ...(opts.afresh ? { afresh: true } : {}) }
  return cert
}
